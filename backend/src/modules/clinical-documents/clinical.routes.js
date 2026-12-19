import { env, check, patientFor, one, rows as query } from "../platform/common.js";
import { snapshot } from "../platform/templates.js";
import { cleanValues, resolveDocument } from "../platform/document.js";
import { templatePdf } from "../platform/document-pdf.js";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { Router, raw } from "express";
import { z } from "zod";
import { db } from "../../config/db.js";
import { AppError } from "../../shared/errors/AppError.js";
import { authMiddleware } from "../../shared/middlewares/authMiddleware.js";
import { asyncHandler } from "../../shared/utils/asyncHandler.js";
import {
  decodeClinicalKey,
  encrypt,
  decrypt,
  reportSchema,
  requireComplete,
  requirePdf,
  requireTransition,
  sha256,
  uploadLimit
} from "./clinical.domain.js";
import { makeReportPdf } from "./clinical.pdf.js";
import { activeCase, audit, touch } from "./clinical.repository.js";
import { transaction } from "../../shared/db/transaction.js";

const uuid = z.guid();
const previewFile = fileURLToPath(new URL("./professional-preview.json", import.meta.url));
const whole = z.coerce.number().int().min(1).max(4294967295);
const binaries = Object.freeze({ original: "frozen_pdf", assinado: "signed_pdf", recibo: "receipt_pdf" });

async function editableCase(conn, owner, id) {
  if (!env.platform) return activeCase(conn, owner, id, true);
  const link = await one(
    "SELECT patient_id FROM clinical_cases WHERE id=? AND owner_id=?",
    [id, owner],
    conn
  );
  check(link, "Caso não encontrado.");
  if (link.patient_id) await patientFor(owner, link.patient_id, conn, true);
  const row = await activeCase(conn, owner, id, true);
  check(row.patient_id === link.patient_id, "O vínculo do caso mudou. Reabra antes de continuar.", 409);
  return row;
}

export function createClinicalRoutes() {
  const endpoints = Router();
  const enabled = process.env.CLINICAL_DOCUMENTS_ENABLED === "true";
  const key = enabled ? decodeClinicalKey(process.env.CLINICAL_ENCRYPTION_KEY) : null;
  const protect = (value, id, version, type) => encrypt(key, value, `${id}:${version}:${type}`);
  const reveal = (value, id, version, type) => decrypt(key, value, `${id}:${version}:${type}`);
  const bodyFor = (row, id) => JSON.parse(reveal(row.body, id, row.version, "body"));
  const sendPdf = (res, contents, filename) =>
    res.type("application/pdf").attachment(filename).send(contents);

  endpoints.get("/admin/professional-preview", authMiddleware, (req, res) => {
    if (!env.platform && req.user.role !== "admin") throw new AppError("Acesso restrito.", 403);
    res.set("Cache-Control", "private, no-store");
    res.sendFile(previewFile);
  });

  endpoints.use(
    "/professional",
    (req, res, next) => {
      res.set("Cache-Control", "no-store, private");
      if (!enabled)
        return res.status(404).json({ error: "Área profissional não habilitada neste ambiente." });
      next();
    },
    authMiddleware,
    asyncHandler(async (req, res, next) => {
      if ((!env.platform && req.user.role !== "admin") || !/^\d+$/.test(String(req.user.sub)))
        throw new AppError("Acesso restrito.", 403);
      const [[profile]] = await db.execute(
        "SELECT p.crp, u.name FROM clinical_profiles p JOIN users u ON u.id = p.owner_id WHERE u.id = ?",
        [req.user.sub]
      );
      if (!profile) throw new AppError("Perfil profissional não habilitado.", 403);
      req.profile = { owner: req.user.sub, author: profile.name, crp: profile.crp };
      next();
    })
  );
  const add = (method, path, handler) => endpoints[method](`/professional${path}`, asyncHandler(handler));
  add("get", "/cases", async (req, res) => {
    const [rows] = await db.execute(
      `SELECT c.id, c.updated_at AS updatedAt, v.version, v.status, v.body
      FROM clinical_cases c JOIN clinical_report_versions v ON v.case_id = c.id AND v.version = c.current_version
      WHERE c.owner_id = ? ORDER BY c.updated_at DESC LIMIT 100`,
      [req.profile.owner]
    );
    // Audit listing access without copying names, case content or request payloads into logs.
    await transaction(async (conn) => {
      for (const row of rows) await audit(conn, req.profile.owner, row.id, row.version, "list_read");
    });
    res.json(rows.map(({ body, ...row }) => ({ ...row, label: bodyFor({ ...row, body }, row.id).label })));
  });
  add("post", "/cases", async (req, res) => {
    const body = (env.platform ? reportSchema.strip() : reportSchema).parse(req.body);
    const id = randomUUID();
    const { owner } = req.profile;
    await transaction(async (conn) => {
      if (env.platform) {
        const link = await snapshot(conn, req.profile, req.body);
        if (link.snapshot) {
          body.snapshot = link.snapshot;
          body.values = {};
        }
        await conn.execute(
          "INSERT INTO clinical_cases(id,owner_id,patient_id,appointment_id) VALUES(?,?,?,?)",
          [id, owner, link.patientId, link.appointmentId || null]
        );
      } else await conn.execute("INSERT INTO clinical_cases (id, owner_id) VALUES (?, ?)", [id, owner]);
      await conn.execute("INSERT INTO clinical_report_versions (case_id, version, body) VALUES (?, 1, ?)", [
        id,
        protect(JSON.stringify(body), id, 1, "body")
      ]);
      if (body.snapshot)
        await query(
          "UPDATE clinical_report_versions SET template_id=?,template_version=? WHERE case_id=?",
          [body.snapshot.id, body.snapshot.version, id],
          conn
        );
      await audit(conn, owner, id, 1, "create");
    });
    res.status(201).json({ id, version: 1, revision: 1 });
  });
  add("get", "/cases/:id", async (req, res) => {
    const id = uuid.parse(req.params.id);
    const { owner, ...author } = req.profile;
    const dto = await transaction(async (conn) => {
      const row = await activeCase(conn, owner, id);
      const [versions] = await conn.execute(
        `SELECT version, status, HEX(frozen_hash) AS frozenHash, HEX(signed_hash) AS signedHash
        FROM clinical_report_versions WHERE case_id = ? ORDER BY version DESC`,
        [id]
      );
      const [events] = await conn.execute(
        `SELECT version, action, occurred_at AS occurredAt FROM clinical_audit_events
        WHERE case_id = ? AND owner_id = ? AND action NOT IN ('list_read','read') ORDER BY id DESC LIMIT 30`,
        [id, owner]
      );
      await audit(conn, owner, id, row.version, "read");
      const { snapshot: stored, ...report } = bodyFor(row, id);
      let patient = null,
        model = null;
      if (env.platform) {
        if (row.patient_id) {
          const p = await patientFor(owner, row.patient_id, conn);
          patient = { id: p.id, name: p.socialName || p.name, birth: p.birth, archived: p.archived };
          const releases = await query(
            "SELECT version FROM clinical_report_releases WHERE case_id=? AND patient_id=? AND revoked_at IS NULL",
            [id, p.id],
            conn
          );
          for (const v of versions) v.released = releases.some((r) => r.version === v.version);
        }
        if (stored)
          model = { name: stored.template.name, version: stored.version, fields: stored.template.fields };
      }
      return {
        id,
        version: row.version,
        revision: row.revision,
        status: row.status,
        report,
        author,
        versions,
        events,
        ...(env.platform ? { patient, model } : {})
      };
    });
    res.json(dto);
  });
  add("put", "/cases/:id", async (req, res) => {
    const id = uuid.parse(req.params.id);
    const { version, revision, report } = z
      .object({
        version: whole,
        revision: whole,
        report: env.platform
          ? reportSchema.extend({ values: z.record(z.string(), z.unknown()).optional() })
          : reportSchema
      })
      .strict()
      .parse(req.body);
    const { owner } = req.profile;
    await transaction(async (conn) => {
      const row = await editableCase(conn, owner, id);
      if (row.version !== version) throw new AppError("Reabra a versão atual do caso.", 409);
      requireTransition(row, "edit", revision);
      if (env.platform) {
        const stored = bodyFor(row, id).snapshot;
        if (stored) {
          report.snapshot = stored;
          report.values = await cleanValues(stored.template, report.values);
        } else delete report.values;
      }
      await conn.execute(
        "UPDATE clinical_report_versions SET body = ?, revision = revision + 1 WHERE case_id = ? AND version = ?",
        [protect(JSON.stringify(report), id, row.version, "body"), id, row.version]
      );
      await touch(conn, id);
      await audit(conn, owner, id, row.version, "edit");
    });
    res.json({ revision: revision + 1 });
  });
  if (env.platform)
    add("post", "/cases/:id/preview", async (req, res) => {
      const id = uuid.parse(req.params.id),
        owner = req.profile.owner;
      const row = await activeCase(db, owner, id);
      check(row.status === "draft", "A prévia está disponível durante a edição do rascunho.", 409);
      const body = bodyFor(row, id);
      const patient = row.patient_id ? await patientFor(owner, row.patient_id) : null;
      if (!patient?.archived) {
        Object.assign(body, reportSchema.strip().parse(req.body));
        if (body.snapshot) body.values = await cleanValues(body.snapshot.template, req.body.values);
      }
      await audit(db, owner, id, row.version, "preview");
      const pdf = body.snapshot
        ? await templatePdf(body, row.version, "draft")
        : await makeReportPdf(body, { ...req.profile, caseId: id, version: row.version, draft: true });
      sendPdf(res, pdf, "previa-rascunho.pdf");
    });
  add("post", "/cases/:id/finalize", async (req, res) => {
    const id = uuid.parse(req.params.id);
    const { version, revision } = z.object({ version: whole, revision: whole }).strict().parse(req.body);
    const { owner, ...author } = req.profile;
    const saved = await activeCase(db, owner, id);
    if (env.platform && saved.patient_id) await patientFor(owner, saved.patient_id, db, true, false);
    if (saved.version !== version) throw new AppError("Reabra a versão atual do caso.", 409);
    requireTransition(saved, "finalize", revision);
    const body = bodyFor(saved, id);
    if (body.snapshot) resolveDocument(body, true);
    else requireComplete(body);
    const pdf = body.snapshot
      ? await templatePdf(body, saved.version)
      : await makeReportPdf(body, { ...author, version: saved.version, caseId: id });
    await transaction(async (conn) => {
      const row = await editableCase(conn, owner, id);
      if (row.version !== saved.version) throw new AppError("Reabra a versão atual do caso.", 409);
      requireTransition(row, "finalize", revision);
      await conn.execute(
        `UPDATE clinical_report_versions SET body = ?, frozen_pdf = ?, frozen_hash = ?, status = 'ready',
        revision = revision + 1 WHERE case_id = ? AND version = ?`,
        [
          protect(JSON.stringify(body), id, row.version, "body"),
          protect(pdf, id, row.version, "original"),
          sha256(pdf),
          id,
          row.version
        ]
      );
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
      const row = await editableCase(conn, owner, id);
      if (row.status === "draft" || row.version !== version || row.revision !== revision)
        throw new AppError("Reabra a versão atual do caso.", 409);
      const newVersion = version + 1;
      const next = bodyFor(row, id);
      if (next.snapshot) delete next.snapshot.issue;
      await conn.execute("INSERT INTO clinical_report_versions (case_id, version, body) VALUES (?, ?, ?)", [
        id,
        newVersion,
        protect(JSON.stringify(next), id, newVersion, "body")
      ]);
      if (next.snapshot)
        await query(
          "UPDATE clinical_report_versions SET template_id=?,template_version=? WHERE case_id=? AND version=?",
          [next.snapshot.id, next.snapshot.version, id, newVersion],
          conn
        );
      await conn.execute("UPDATE clinical_cases SET current_version = ? WHERE id = ?", [newVersion, id]);
      await audit(conn, owner, id, newVersion, "revise");
      return newVersion;
    });
    res.status(201).json({ version: nextVersion });
  });
  endpoints.post(
    "/professional/cases/:id/:version/attach/:kind",
    raw({ type: "application/pdf", limit: uploadLimit }),
    asyncHandler(async (req, res) => {
      const id = uuid.parse(req.params.id);
      const version = whole.parse(req.params.version);
      const revision = whole.parse(req.get("X-Report-Revision"));
      const kind = z.enum(["assinado", "recibo"]).parse(req.params.kind);
      const { owner } = req.profile;
      if (req.get("X-Manual-Review") !== "confirmed")
        throw new AppError("Registre a conferência profissional antes de anexar.", 422);
      requirePdf(req.body);
      const [column, hashColumn, status, action] =
        kind === "assinado"
          ? ["signed_pdf", "signed_hash", "signed", "sign"]
          : ["receipt_pdf", "receipt_hash", "delivered", "deliver"];
      const hash = sha256(req.body);
      await transaction(async (conn) => {
        const row = await editableCase(conn, owner, id);
        if (version !== row.version)
          throw new AppError("Somente a versão atual pode receber novos anexos.", 409);
        requireTransition(row, action, revision);
        if (kind === "assinado" && hash.equals(row.frozen_hash))
          throw new AppError("O arquivo é o PDF original, sem alteração de assinatura.", 422);
        if (kind === "recibo") {
          const [[{ signed_hash }]] = await conn.execute(
            "SELECT signed_hash FROM clinical_report_versions WHERE case_id = ? AND version = ?",
            [id, version]
          );
          if (hash.equals(row.frozen_hash) || hash.equals(signed_hash))
            throw new AppError("Anexe o comprovante, e não o próprio laudo.", 422);
        }
        await conn.execute(
          `UPDATE clinical_report_versions SET ${column} = ?, ${hashColumn} = ?,
        status = ?, revision = revision + 1 WHERE case_id = ? AND version = ?`,
          [protect(req.body, id, version, kind), hash, status, id, version]
        );
        await touch(conn, id);
        await audit(conn, owner, id, version, action === "sign" ? "signature_reviewed" : "receipt_reviewed");
      });
      res.status(204).end();
    })
  );
  add("get", "/cases/:id/:version/pdf/:kind", async (req, res) => {
    const id = uuid.parse(req.params.id);
    const version = whole.parse(req.params.version);
    const kind = z.enum(Object.keys(binaries)).parse(req.params.kind);
    const column = binaries[kind];
    const { owner } = req.profile;
    const contents = await transaction(async (conn) => {
      const [[row]] = await conn.execute(
        `SELECT v.${column} AS contents FROM clinical_cases c
        JOIN clinical_report_versions v ON v.case_id = c.id WHERE c.owner_id = ? AND c.id = ? AND v.version = ?`,
        [owner, id, version]
      );
      if (!row?.contents) throw new AppError("Arquivo não encontrado.", 404);
      await audit(conn, owner, id, version, `download_${kind}`);
      return reveal(row.contents, id, version, kind);
    });
    sendPdf(res, contents, `laudo-v${version}-${kind}.pdf`);
  });
  return endpoints;
}
