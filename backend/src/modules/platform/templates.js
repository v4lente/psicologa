import { Router } from "express";
import { randomUUID } from "node:crypto";
import {
  rows,
  one,
  transaction,
  z,
  uuid,
  int,
  seal,
  reveal,
  check,
  log,
  wrap,
  db,
  env,
  patientFor
} from "./common.js";
import { cleanTemplate, systemValues, cleanImage } from "./document.js";
import { templatePdf } from "./document-pdf.js";

const accessible =
  "(t.scope='private' AND t.creator=? OR t.scope='global' AND t.published IS NOT NULL AND (t.audience='all' OR EXISTS(SELECT 1 FROM document_template_shares s WHERE s.template_id=t.id AND s.owner_id=?)))";
async function lookup(scope, actor, id, version, conn = db) {
  const admin = scope === "global";
  const row = await one(
    "SELECT t.* FROM document_templates t WHERE t.id=? AND " +
      (admin ? "t.scope='global'" : "t.archived=0 AND " + accessible),
    admin ? [id] : [id, actor, actor],
    conn
  );
  check(row);
  const editable = admin || row.scope === "private";
  const v = version || (editable ? row.latest : row.published);
  check(editable || v === row.published);
  const data = await one(
    "SELECT body FROM document_template_versions WHERE template_id=? AND version=?",
    [id, v],
    conn
  );
  check(data);
  return {
    id,
    version: v,
    editable,
    body: reveal(data.body, id + ":" + v),
    published: row.published,
    scope: row.scope
  };
}
export async function snapshot(conn, profile, payload) {
  const { patientId, appointmentId, templateId, templateVersion } = z
    .object({
      patientId: uuid,
      appointmentId: int.nullish(),
      templateId: uuid.nullish(),
      templateVersion: int.optional()
    })
    .parse(payload);
  const owner = profile.owner,
    p = await patientFor(owner, patientId, conn, true);
  const appointment = appointmentId
    ? await one(
        "SELECT DATE_FORMAT(date,'%Y-%m-%d') AS date FROM appointments WHERE id=? AND owner_id=? AND patient_id=?",
        [appointmentId, owner, p.id],
        conn
      )
    : null;
  check(!appointmentId || appointment);
  if (!templateId) return { patientId, appointmentId };
  check(env.templates);
  const { body, version } = await lookup("private", owner, templateId, templateVersion, conn);
  const logo = await one(
    "SELECT d.data,d.id FROM platform_accounts a JOIN document_template_assets d ON a.logo_id=d.id WHERE a.user_id=? AND d.creator=?",
    [owner, owner],
    conn
  );
  const system = systemValues(p, profile, appointment, logo ? reveal(logo.data, "logo:" + logo.id) : "");
  for (const k of body.used) {
    if (Object.hasOwn(system, k)) check(system[k], "Antes de criar o laudo, informe " + k + ".", 422);
  }
  return {
    patientId,
    appointmentId,
    snapshot: {
      id: templateId,
      version,
      template: body,
      birth: p.birth,
      system: Object.fromEntries(
        Object.entries(system).filter(
          ([k]) => body.used.includes(k) || ["psicologo.nome", "psicologo.crp"].includes(k)
        )
      )
    }
  };
}
async function write(conn, actor, id, version, body) {
  await rows(
    "INSERT INTO document_template_versions(template_id,version,name,category,description,body) VALUES(?,?,?,?,?,?)",
    [id, version, body.name, body.category, body.description, seal(body, id + ":" + version)],
    conn
  );
  await log(actor, "template_saved", id + " v" + version, conn);
}
export function templates(scope) {
  const api = Router(),
    admin = scope === "global";
  api.get(
    "/",
    wrap(async (req, res) => {
      const actor = req.user.sub;
      res.json(
        await rows(
          "SELECT t.id,t.scope,t.published,t.archived,v.name,v.category,v.description,v.version FROM document_templates t JOIN document_template_versions v ON t.id=v.template_id AND v.version=" +
            (admin
              ? "t.latest WHERE t.scope='global'"
              : "IF(t.scope='global',t.published,t.latest) WHERE t.archived=0 AND " + accessible) +
            " ORDER BY v.created_at DESC",
          admin ? [] : [actor, actor]
        )
      );
    })
  );
  api.post(
    "/preview",
    wrap(async (req, res) => {
      const template = await cleanTemplate(req.body);
      res.type("application/pdf").send(await templatePdf({ snapshot: { template } }, 1, "sample"));
    })
  );
  if (!admin)
    api.post(
      "/logo",
      wrap(async (req, res) => {
        const data = await cleanImage(req.body.src),
          id = randomUUID(),
          actor = req.user.sub;
        await transaction(async (conn) => {
          await rows(
            "INSERT INTO document_template_assets VALUES(?,?,?)",
            [id, actor, seal(data, "logo:" + id)],
            conn
          );
          await rows("UPDATE platform_accounts SET logo_id=? WHERE user_id=?", [id, actor], conn);
          await log(actor, "logo_saved", id, conn);
        });
        res.sendStatus(204);
      })
    );
  api.get(
    "/:id",
    wrap(async (req, res) => {
      const t = await lookup(
        scope,
        req.user.sub,
        uuid.parse(req.params.id),
        req.query.version ? int.parse(req.query.version) : null
      );
      if (t.editable)
        t.history = await rows(
          "SELECT version,created_at AS created FROM document_template_versions WHERE template_id=? ORDER BY version DESC",
          [t.id]
        );
      if (admin) {
        t.audience = (await one("SELECT audience FROM document_templates WHERE id=?", [t.id])).audience;
        t.owners = (
          await rows("SELECT owner_id FROM document_template_shares WHERE template_id=?", [t.id])
        ).map((r) => r.owner_id);
      }
      res.json(t);
    })
  );
  api.post(
    "/",
    wrap(async (req, res) => {
      const actor = req.user.sub,
        id = randomUUID();
      const body = await cleanTemplate(req.body);
      await transaction(async (conn) => {
        await rows(
          "INSERT INTO document_templates(id,creator,scope,latest) VALUES(?,?,?,1)",
          [id, actor, scope],
          conn
        );
        await write(conn, actor, id, 1, body);
      });
      res.status(201).json({ id, version: 1 });
    })
  );
  api.put(
    "/:id",
    wrap(async (req, res) => {
      const actor = req.user.sub,
        id = uuid.parse(req.params.id),
        version = int.parse(req.body.version) + 1;
      const body = await cleanTemplate(req.body);
      await transaction(async (conn) => {
        const updated = await rows(
          "UPDATE document_templates SET latest=? WHERE id=? AND latest=? AND archived=0 AND scope=?" +
            (admin ? "" : " AND creator=?"),
          [version, id, version - 1, scope, ...(admin ? [] : [actor])],
          conn
        );
        check(updated.affectedRows, "Modelo indisponível ou alterado. Reabra a versão atual.", 409);
        await write(conn, actor, id, version, body);
      });
      res.json({ id, version });
    })
  );
  api.post(
    "/:id/archive",
    wrap(async (req, res) => {
      const actor = req.user.sub,
        id = uuid.parse(req.params.id);
      const updated = await rows(
        "UPDATE document_templates SET archived=1,published=NULL WHERE id=? AND scope=?" +
          (admin ? "" : " AND creator=?"),
        [id, scope, ...(admin ? [] : [actor])]
      );
      check(updated.affectedRows);
      await log(actor, "template_archived", id);
      res.sendStatus(204);
    })
  );
  if (admin)
    api.post(
      "/:id/publish",
      wrap(async (req, res) => {
        const id = uuid.parse(req.params.id);
        const { audience, owners, version } = z
          .object({
            audience: z.enum(["selected", "all"]),
            owners: z.array(int).max(500).default([]),
            version: int
          })
          .parse(req.body);
        check(audience === "all" || owners.length, "Selecione ao menos um profissional.", 422);
        const t = await lookup(scope, req.user.sub, id, version);
        await templatePdf({ snapshot: { template: t.body } }, version, "sample");
        await transaction(async (conn) => {
          const updated = await rows(
            "UPDATE document_templates SET published=?,audience=?,archived=0 WHERE id=? AND scope='global'",
            [version, audience, id],
            conn
          );
          check(updated.affectedRows);
          await rows("DELETE FROM document_template_shares WHERE template_id=?", [id], conn);
          if (audience === "selected")
            for (const owner of new Set(owners)) {
              check(await one("SELECT owner_id FROM clinical_profiles WHERE owner_id=?", [owner], conn));
              await rows("INSERT INTO document_template_shares VALUES(?,?)", [id, owner], conn);
            }
          await log(req.user.sub, "template_published", id + " v" + version, conn);
        });
        res.sendStatus(204);
      })
    );
  return api;
}
