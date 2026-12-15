import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { Router, raw } from "express";
import { z } from "zod";
import { db } from "../../config/db.js";
import { AppError } from "../../shared/errors/AppError.js";
import { authMiddleware } from "../../shared/middlewares/authMiddleware.js";
import { asyncHandler } from "../../shared/utils/asyncHandler.js";
import { decodeClinicalKey, encrypt, decrypt, reportSchema, requireComplete, requirePdf, requireTransition, sha256, uploadLimit } from "./clinical.domain.js";
import { makeReportPdf } from "./clinical.pdf.js";
import { activeCase, audit, touch, transaction } from "./clinical.repository.js";

const uuid = z.string().uuid();
const previewFile = fileURLToPath(new URL("./professional-preview.json", import.meta.url));
const whole = z.coerce.number().int().min(1).max(4294967295);
const binaries = Object.freeze({ original: "frozen_pdf", assinado: "signed_pdf", recibo: "receipt_pdf" });

export function createClinicalRoutes() {
  const endpoints = Router();
  const enabled = process.env.CLINICAL_DOCUMENTS_ENABLED === "true";
  const key = enabled ? decodeClinicalKey(process.env.CLINICAL_ENCRYPTION_KEY) : null;
  const protect = (value, id, version, type) => encrypt(key, value, `${id}:${version}:${type}`);
  const reveal = (value, id, version, type) => decrypt(key, value, `${id}:${version}:${type}`);
  const bodyFor = (row, id) => JSON.parse(reveal(row.body, id, row.version, "body"));
  const sendPdf = (res, contents, filename) => res.type("application/pdf").attachment(filename).send(contents);

  endpoints.get("/admin/professional-preview", authMiddleware, (req, res) => {
    if (req.user.role !== "admin") throw new AppError("Acesso restrito.", 403);
    res.set("Cache-Control", "private, no-store");
    res.sendFile(previewFile);
  });

  endpoints.use("/professional", (req, res, next) => {
    res.set("Cache-Control", "no-store, private");
    if (!enabled) return res.status(404).json({ error: "Área profissional não habilitada neste ambiente." });
    next();
  }, authMiddleware, asyncHandler(async (req, res, next) => {
    if (req.user.role !== "admin" || !/^\d+$/.test(String(req.user.sub))) throw new AppError("Acesso restrito.", 403);
    const [[profile]] = await db.execute(
      "SELECT p.crp, u.name FROM clinical_profiles p JOIN users u ON u.id = p.owner_id WHERE u.id = ? AND u.role = 'admin'",
      [req.user.sub]
    );
    if (!profile) throw new AppError("Perfil profissional não habilitado.", 403);
    req.profile = { owner: req.user.sub, author: profile.name, crp: profile.crp };
    next();
  }));
  const add = (method, path, handler) => endpoints[method](`/professional${path}`, asyncHandler(handler));
  add("get", "/cases", async (req, res) => {
    const [rows] = await db.execute(`SELECT c.id, c.updated_at AS updatedAt, v.version, v.status, v.body
      FROM clinical_cases c JOIN clinical_report_versions v ON v.case_id = c.id AND v.version = c.current_version
      WHERE c.owner_id = ? ORDER BY c.updated_at DESC LIMIT 100`, [req.profile.owner]);
    // Audit listing access without copying names, case content or request payloads into logs.
    await transaction(async (conn) => {
      for (const row of rows) await audit(conn, req.profile.owner, row.id, row.version, "list_read");
    });
    res.json(rows.map(({ body, ...row }) => ({ ...row, label: bodyFor({ ...row, body }, row.id).label })));
  });
  add("post", "/cases", async (req, res) => {
    const body = reportSchema.parse(req.body);
    const id = randomUUID();
    const { owner } = req.profile;
    await transaction(async (conn) => {
      await conn.execute("INSERT INTO clinical_cases (id, owner_id) VALUES (?, ?)", [id, owner]);
      await conn.execute("INSERT INTO clinical_report_versions (case_id, version, body) VALUES (?, 1, ?)",
        [id, protect(JSON.stringify(body), id, 1, "body")]);
      await audit(conn, owner, id, 1, "create");
    });
    res.status(201).json({ id, version: 1, revision: 1 });
  });
  add("get", "/cases/:id", async (req, res) => {
    const id = uuid.parse(req.params.id);
    const { owner, ...author } = req.profile;
    const dto = await transaction(async (conn) => {
      const row = await activeCase(conn, owner, id);
      const [versions] = await conn.execute(`SELECT version, status, HEX(frozen_hash) AS frozenHash, HEX(signed_hash) AS signedHash
        FROM clinical_report_versions WHERE case_id = ? ORDER BY version DESC`, [id]);
      const [events] = await conn.execute(`SELECT version, action, occurred_at AS occurredAt FROM clinical_audit_events
        WHERE case_id = ? AND owner_id = ? AND action NOT IN ('list_read','read') ORDER BY id DESC LIMIT 30`, [id, owner]);
      await audit(conn, owner, id, row.version, "read");
      return { id, version: row.version, revision: row.revision, status: row.status, report: bodyFor(row, id), author, versions, events };
    });
    res.json(dto);
  });
  add("put", "/cases/:id", async (req, res) => {
    const id = uuid.parse(req.params.id);
    const { version, revision, report } = z.object({ version: whole, revision: whole, report: reportSchema }).strict().parse(req.body);
    const { owner } = req.profile;
    await transaction(async (conn) => {
      const row = await activeCase(conn, owner, id, true);
      if (row.version !== version) throw new AppError("Reabra a versão atual do caso.", 409);
      requireTransition(row, "edit", revision);
      await conn.execute("UPDATE clinical_report_versions SET body = ?, revision = revision + 1 WHERE case_id = ? AND version = ?",
        [protect(JSON.stringify(report), id, row.version, "body"), id, row.version]);
      await touch(conn, id);
      await audit(conn, owner, id, row.version, "edit");
    });
    res.json({ revision: revision + 1 });
  });
  add("post", "/cases/:id/finalize", async (req, res) => {
    const id = uuid.parse(req.params.id);
    const { version, revision } = z.object({ version: whole, revision: whole }).strict().parse(req.body);
    const { owner, ...author } = req.profile;
    const saved = await activeCase(db, owner, id);
    if (saved.version !== version) throw new AppError("Reabra a versão atual do caso.", 409);
    requireTransition(saved, "finalize", revision);
    const body = bodyFor(saved, id);
    requireComplete(body);
    const pdf = await makeReportPdf(body, { ...author, version: saved.version, caseId: id });
    await transaction(async (conn) => {
      const row = await activeCase(conn, owner, id, true);
      if (row.version !== saved.version) throw new AppError("Reabra a versão atual do caso.", 409);
      requireTransition(row, "finalize", revision);
      await conn.execute(`UPDATE clinical_report_versions SET frozen_pdf = ?, frozen_hash = ?, status = 'ready',
        revision = revision + 1 WHERE case_id = ? AND version = ?`,
        [protect(pdf, id, row.version, "original"), sha256(pdf), id, row.version]);
      await touch(conn, id);
      await audit(conn, owner, id, row.version, "finalize");
    });
    res.status(204).end();
  });
  add("post", "/cases/:id/revise", async (req, res) => {
    const id = uuid.parse(req.params.id);
    const { version, revision } = z.object({ version: whole, revision: whole }).strict().parse(req.body);
    const { owner } = req.profile;
    const nextVersion = await transaction(async (conn) => {
      const row = await activeCase(conn, owner, id, true);
      if (row.status === "draft" || row.version !== version || row.revision !== revision) throw new AppError("Reabra a versão atual do caso.", 409);
      const newVersion = version + 1;
      await conn.execute("INSERT INTO clinical_report_versions (case_id, version, body) VALUES (?, ?, ?)",
        [id, newVersion, protect(JSON.stringify(bodyFor(row, id)), id, newVersion, "body")]);
      await conn.execute("UPDATE clinical_cases SET current_version = ? WHERE id = ?", [newVersion, id]);
      await audit(conn, owner, id, newVersion, "revise");
      return newVersion;
    });
    res.status(201).json({ version: nextVersion });
  });
  endpoints.post("/professional/cases/:id/:version/attach/:kind", raw({ type: "application/pdf", limit: uploadLimit }), asyncHandler(async (req, res) => {
    const id = uuid.parse(req.params.id);
    const version = whole.parse(req.params.version);
    const revision = whole.parse(req.get("X-Report-Revision"));
    const kind = z.enum(["assinado", "recibo"]).parse(req.params.kind);
    const { owner } = req.profile;
    if (req.get("X-Manual-Review") !== "confirmed") throw new AppError("Registre a conferência profissional antes de anexar.", 422);
    requirePdf(req.body);
    const [column, hashColumn, status, action] = kind === "assinado"
      ? ["signed_pdf", "signed_hash", "signed", "sign"] : ["receipt_pdf", "receipt_hash", "delivered", "deliver"];
    const hash = sha256(req.body);
    await transaction(async (conn) => {
      const row = await activeCase(conn, owner, id, true);
      if (version !== row.version) throw new AppError("Somente a versão atual pode receber novos anexos.", 409);
      requireTransition(row, action, revision);
      if (kind === "assinado" && hash.equals(row.frozen_hash)) throw new AppError("O arquivo é o PDF original, sem alteração de assinatura.", 422);
      if (kind === "recibo") {
        const [[{ signed_hash }]] = await conn.execute("SELECT signed_hash FROM clinical_report_versions WHERE case_id = ? AND version = ?", [id, version]);
        if (hash.equals(row.frozen_hash) || hash.equals(signed_hash)) throw new AppError("Anexe o comprovante, e não o próprio laudo.", 422);
      }
      await conn.execute(`UPDATE clinical_report_versions SET ${column} = ?, ${hashColumn} = ?,
        status = ?, revision = revision + 1 WHERE case_id = ? AND version = ?`,
        [protect(req.body, id, version, kind), hash, status, id, version]);
      await touch(conn, id);
      await audit(conn, owner, id, version, action === "sign" ? "signature_reviewed" : "receipt_reviewed");
    });
    res.status(204).end();
  }));
  add("get", "/cases/:id/:version/pdf/:kind", async (req, res) => {
    const id = uuid.parse(req.params.id);
    const version = whole.parse(req.params.version);
    const kind = z.enum(Object.keys(binaries)).parse(req.params.kind);
    const column = binaries[kind];
    const { owner } = req.profile;
    const contents = await transaction(async (conn) => {
      const [[row]] = await conn.execute(`SELECT v.${column} AS contents FROM clinical_cases c
        JOIN clinical_report_versions v ON v.case_id = c.id WHERE c.owner_id = ? AND c.id = ? AND v.version = ?`,
        [owner, id, version]);
      if (!row?.contents) throw new AppError("Arquivo não encontrado.", 404);
      await audit(conn, owner, id, version, `download_${kind}`);
      return reveal(row.contents, id, version, kind);
    });
    sendPdf(res, contents, `laudo-v${version}-${kind}.pdf`);
  });
  return endpoints;
}
