import { Router } from "express";
import { check, localDay, log, one, patientFor, rows, seal, timeline, transaction, wrap, z, int, uuid } from "./common.js";
import { cleanClinicalText } from "./document.js";
import { requirePdf } from "../clinical-documents/clinical.domain.js";
import { createAppointment, removeCancelledAppointmentEvent } from "../appointments/appointments.service.js";
import { createAppointmentSchema } from "../appointments/appointments.schema.js";
import { appointmentFor, clinicalContext, openRecord, readNotes, readPatientPage, readReportShelf, readSchedule,
  readTemplates, readWorkspace } from "./workspace-data.js";

export const workspace = Router();
const date = z.string().date().refine((value) => value <= localDay());
const revision = z.number().int().min(0).max(4294967294);
const shortText = (max) => z.string().trim().min(1).max(max);
const recordSeal = (kind, owner, id, body) => seal(body, clinicalContext(kind, owner, id));
const meaningfulText = (node) => Boolean(node?.text?.trim() || node?.content?.some(meaningfulText));

async function checkedAppointment(conn, owner, appointmentId, patientId, write = true) {
  const initial = await appointmentFor(owner, appointmentId, conn);
  check(initial);
  const target = patientId || initial.patientId;
  if (target) await patientFor(owner, target, conn, write);
  const live = await appointmentFor(owner, appointmentId, conn, true);
  check(live && live.patientId === initial.patientId, "O vínculo da consulta mudou. Reabra a consulta.", 409);
  check(!patientId || !live.patientId || live.patientId === patientId, "A consulta pertence a outro paciente.", 409);
  return live;
}

workspace.get("/", wrap(async (req, res) => {
  const query = z.object({ patient: uuid.optional(), appointment: int.optional(), view: z.enum(["profile", "session", "identity"]).optional(),
    from: z.string().date().optional(), to: z.string().date().optional() }).refine(({ from, to }) => !from || !to || from <= to).parse(req.query);
  res.json(await transaction((conn) => readWorkspace(req.user.sub, query, conn)));
}));

workspace.get("/day", wrap(async (req, res) => {
  res.json(await transaction((conn) => readSchedule(req.user.sub, { day: true }, conn)));
}));

workspace.get("/active", wrap(async (req, res) => {
  const owner = req.user.sub;
  const active = await one(`SELECT s.appointment_id FROM clinical_sessions s JOIN patient_professionals p
    ON p.patient_id=s.patient_id AND p.owner_id=s.owner_id WHERE s.active_owner=?`, [owner]);
  if (active) await log(owner, "workspace_active_read", active.appointment_id);
  res.json({ id: active ? String(active.appointment_id) : null });
}));

workspace.get("/agenda", wrap(async (req, res) => {
  const range = z.object({ from: z.string().date(), to: z.string().date() })
    .refine(({ from, to }) => from <= to && Date.parse(to) - Date.parse(from) <= 42 * 86400000).parse(req.query);
  res.json(await transaction((conn) => readSchedule(req.user.sub, range, conn)));
}));

workspace.get("/patients", wrap(async (req, res) => {
  const query = z.object({ q: z.string().max(120).default(""), status: z.enum(["all", "active", "archived"]).default("all"),
    page: int.default(1), limit: int.refine((value) => value <= 50).default(25) }).parse(req.query);
  res.json(await transaction((conn) => readPatientPage(req.user.sub, query, conn)));
}));

workspace.get("/patients/:id/identity", wrap(async (req, res) => {
  const owner = req.user.sub;
  const id = uuid.parse(req.params.id);
  res.json(await transaction(async (conn) => {
    const { name, socialName, birth, archived } = await patientFor(owner, id, conn);
    const history = await one("SELECT 1 FROM appointments WHERE owner_id=? AND patient_id=? AND status='completed' LIMIT 1", [owner, id], conn);
    await log(owner, "workspace_identity_read", id, conn);
    return { id, name, social: socialName, birth, archived, hasHistory: Boolean(history) };
  }));
}));

workspace.get("/patients/:id/visits", wrap(async (req, res) => {
  const owner = req.user.sub;
  const id = uuid.parse(req.params.id);
  res.json(await transaction(async (conn) => {
    await patientFor(owner, id, conn);
    await log(owner, "workspace_patient_visits_read", id, conn);
    return rows(`SELECT id,DATE_FORMAT(date,'%Y-%m-%d') AS date,TIME_FORMAT(start_time,'%H:%i') AS time
      FROM appointments WHERE owner_id=? AND patient_id=? ORDER BY date DESC,start_time DESC`, [owner, id], conn);
  }));
}));

workspace.get("/appointments/:id/contact", wrap(async (req, res) => {
  const owner = req.user.sub;
  const id = int.parse(req.params.id);
  res.json(await transaction(async (conn) => {
    const visit = await appointmentFor(owner, id, conn);
    check(visit && !visit.patientId);
    const { email, phone } = await one("SELECT email,phone FROM appointments WHERE id=?", [id], conn);
    await log(owner, "workspace_contact_read", id, conn);
    return { name: visit.guest, email, phone };
  }));
}));

workspace.get("/reports", wrap(async (req, res) => {
  res.json(await transaction((conn) => readReportShelf(req.user.sub, conn)));
}));

workspace.get("/templates", wrap(async (req, res) => {
  res.json({ templates: await readTemplates(req.user.sub) });
}));

workspace.get("/patients/:id/timeline", wrap(async (req, res) => {
  const patient = uuid.parse(req.params.id);
  const { from, to } = z.object({ from: z.string().date().optional(), to: z.string().date().optional() })
    .refine(({ from, to }) => !from || !to || from <= to).parse(req.query);
  const data = await transaction((conn) => readWorkspace(req.user.sub, { patient, from, to, view: "profile" }, conn));
  const eventCollections = ["appointments", "progress", "documents", "plans", "milestones"];
  res.json(Object.fromEntries(eventCollections.map((key) => [key, data[key]])));
}));

workspace.post("/appointments", wrap(async (req, res) => {
  const owner = req.user.sub;
  const { patientId, mode, returnFor, replaces, date, startTime } = createAppointmentSchema.pick({ startTime: true }).extend({
    patientId: uuid, mode: z.enum(["Presencial", "Online"]), returnFor: int.optional(), replaces: int.optional(),
    date: z.string().date()
  }).parse(req.body);
  const patient = await patientFor(owner, patientId, undefined, true);
  check(mode !== "Online" || patient.email, "Informe um e-mail no cadastro para agendar online.", 422);
  res.status(201).json(await createAppointment({
    date, startTime, patientName: patient.name, email: patient.email, phone: patient.phone
  }, { owner, patient: patientId, workspace: { mode, returnFor, replaces } }));
}));

const transitions = {
  confirmed: ["scheduled"],
  waiting: ["confirmed"],
  inSession: ["confirmed", "waiting"],
  completed: ["inSession"],
  cancelled: ["scheduled", "confirmed", "waiting"],
  noShow: ["scheduled", "confirmed", "waiting"]
};
workspace.post("/appointments/:id/state", wrap(async (req, res) => {
  const owner = req.user.sub;
  const id = int.parse(req.params.id);
  const { status, patientId, confirmed } = z.object({
    status: z.enum(["confirmed", "waiting", "inSession", "completed", "cancelled", "noShow"]),
    patientId: uuid.optional(), confirmed: z.literal(true).optional()
  }).parse(req.body);
  await transaction(async (conn) => {
    await one("SELECT owner_id FROM clinical_profiles WHERE owner_id=? FOR UPDATE", [owner], conn);
    const visit = await checkedAppointment(conn, owner, id, patientId);
    check(transitions[status].includes(visit.status), "Mudança de situação indisponível.", 409);
    const patient = visit.patientId || patientId;
    const receiving = ["waiting", "inSession"].includes(status);
    if (receiving) {
      check(patient && confirmed, "Confirme os dados e o vínculo do paciente.", 422);
      check(visit.date === localDay(), "Recepcione a consulta na data do agendamento.", 409);
    } else check(!patientId, "O vínculo só pode ser confirmado na recepção.", 422);
    if (status === "inSession") {
      check(!(await one("SELECT appointment_id FROM clinical_sessions WHERE active_owner=?", [owner], conn)),
        "Encerre o atendimento em andamento antes de iniciar outro.", 409);
    }
    const booking = status === "noShow" ? "cancelled" : receiving ? "confirmed" : status;
    await rows("UPDATE appointments SET status=?,patient_id=? WHERE id=? AND owner_id=?", [booking, patient || null, id, owner], conn);
    if (status !== "confirmed") {
      await rows(`INSERT INTO clinical_sessions(appointment_id,owner_id,patient_id,state,arrived_at,started_at,ended_at)
        VALUES(?,?,?,?,IF(?,UTC_TIMESTAMP(3),NULL),IF(?,UTC_TIMESTAMP(3),NULL),IF(?,UTC_TIMESTAMP(3),NULL))
        ON DUPLICATE KEY UPDATE state=VALUES(state),arrived_at=COALESCE(arrived_at,VALUES(arrived_at)),
        started_at=COALESCE(started_at,VALUES(started_at)),ended_at=COALESCE(ended_at,VALUES(ended_at))`,
        [id, owner, patient || null, status, receiving, status === "inSession", status === "completed"], conn);
    }
    if (patient) await timeline(owner, patient, status === "confirmed" ? status : "session_" + status, id, conn);
    else await log(owner, "session_" + status, id, conn);
  });
  if (status === "cancelled") await removeCancelledAppointmentEvent(owner, id);
  res.sendStatus(204);
}));

workspace.get("/appointments/:id/notes", wrap(async (req, res) => {
  const owner = req.user.sub;
  const id = int.parse(req.params.id);
  res.json(await transaction(async (conn) => {
    check(await appointmentFor(owner, id, conn));
    return readNotes(owner, id, conn);
  }));
}));

workspace.put("/appointments/:id/notes", wrap(async (req, res) => {
  const owner = req.user.sub;
  const id = int.parse(req.params.id);
  const input = z.object({ revision, body: z.unknown() }).parse(req.body);
  const body = await cleanClinicalText(input.body);
  const next = await transaction(async (conn) => {
    await one("SELECT owner_id FROM clinical_profiles WHERE owner_id=? FOR UPDATE", [owner], conn);
    const visit = await checkedAppointment(conn, owner, id);
    check(visit.status === "inSession", "As anotações estão em modo de leitura.", 409);
    const stored = await one("SELECT revision FROM session_notes WHERE appointment_id=? FOR UPDATE", [id], conn);
    check((stored?.revision || 0) === input.revision, "As anotações mudaram em outra aba. Consulte a versão atual.", 409);
    const next = input.revision + 1;
    await rows(`INSERT INTO session_notes(appointment_id,body,revision,updated_at) VALUES(?,?,?,UTC_TIMESTAMP(3))
      ON DUPLICATE KEY UPDATE body=VALUES(body),revision=VALUES(revision),updated_at=VALUES(updated_at)`,
      [id, recordSeal("notes", owner, id, body), next], conn);
    await log(owner, "workspace_notes_saved", id, conn);
    return next;
  });
  res.json({ revision: next });
}));

const progressInput = z.object({
  patientId: uuid, appointmentId: int.optional(), date: date.optional(), context: shortText(200).optional(),
  template: shortText(100), templateId: z.union([uuid, z.enum(["structured", "free"])]).optional(),
  templateDoc: z.unknown().optional(), rich: z.unknown().optional(),
  fields: z.array(z.object({ label: shortText(100), text: z.string().max(6000) })).min(1).max(30),
  revision, finalized: z.boolean()
});

workspace.put("/progress/:id", wrap(async (req, res) => {
  const id = uuid.parse(req.params.id);
  const { sub: owner, name: author } = req.user;
  const input = progressInput.parse(req.body);
  const { patientId, appointmentId, finalized } = input;
  const rich = input.rich ? await cleanClinicalText(input.rich) : undefined;
  const templateDoc = input.templateDoc ? await cleanClinicalText(input.templateDoc) : undefined;
  check(!finalized || input.fields.some(({ text }) => text.trim()) || meaningfulText(rich),
    "Preencha a evolução antes de finalizar.", 422);
  const result = await transaction(async (conn) => {
    await patientFor(owner, patientId, conn, true);
    const visit = appointmentId && await appointmentFor(owner, appointmentId, conn, true);
    if (appointmentId) {
      check(visit && visit.patientId === patientId);
      check(["inSession", "completed"].includes(visit.status), "A consulta ainda não foi iniciada.", 409);
    } else check(input.date && input.context, "Informe a data efetiva e o contexto.", 422);
    const existing = await one("SELECT owner_id,patient_id,appointment_id,revision,finalized_at FROM clinical_progress WHERE id=? FOR UPDATE", [id], conn);
    if (existing) {
      check(String(existing.owner_id) === String(owner) && existing.patient_id === patientId);
      check(String(existing.appointment_id || "") === String(appointmentId || ""), "O vínculo da evolução é permanente.", 409);
      check(!existing.finalized_at, "Use um adendo para complementar uma evolução finalizada.", 409);
    } else if (appointmentId) {
      check(!(await one("SELECT id FROM clinical_progress WHERE appointment_id=?", [appointmentId], conn)),
        "Já existe uma evolução vinculada a esta consulta.", 409);
    }
    check((existing?.revision || 0) === input.revision, "A evolução mudou em outra aba. Reabra o prontuário.", 409);
    const body = recordSeal("progress", owner, id, {
      author, context: input.context, template: input.template, templateId: input.templateId, fields: input.fields, rich, templateDoc
    });
    const effective = visit?.date || input.date;
    const next = input.revision + 1;
    if (existing) {
      await rows("UPDATE clinical_progress SET effective_date=?,body=?,revision=?,finalized_at=IF(?,UTC_TIMESTAMP(3),NULL) WHERE id=?",
        [effective, body, next, finalized, id], conn);
    } else {
      await rows(`INSERT INTO clinical_progress(id,owner_id,patient_id,appointment_id,effective_date,body,revision,created_at,finalized_at)
        VALUES(?,?,?,?,?,?,?,UTC_TIMESTAMP(3),IF(?,UTC_TIMESTAMP(3),NULL))`,
        [id, owner, patientId, appointmentId || null, effective, body, next, finalized], conn);
    }
    await timeline(owner, patientId, finalized ? "progress_finalized" : "progress_saved", id, conn);
    return { id, revision: next };
  });
  res.json(result);
}));

workspace.post("/progress/:id/addenda", wrap(async (req, res) => {
  const { sub: owner, name: author } = req.user;
  const progressId = uuid.parse(req.params.id);
  const { id, text } = z.object({ id: uuid, text: shortText(5000) }).parse(req.body);
  await transaction(async (conn) => {
    const record = await one("SELECT patient_id,finalized_at FROM clinical_progress WHERE id=? AND owner_id=?", [progressId, owner], conn);
    check(record);
    await patientFor(owner, record.patient_id, conn, true);
    check(record.finalized_at, "Finalize a evolução antes de registrar um adendo.", 409);
    const previous = await one("SELECT progress_id,body FROM clinical_progress_addenda WHERE id=?", [id], conn);
    if (previous) {
      check(previous.progress_id === progressId && openRecord("addendum", owner, id, previous.body).text === text,
        "Identificador de adendo já utilizado.", 409);
      return;
    }
    await rows("INSERT INTO clinical_progress_addenda VALUES(?,?,?,UTC_TIMESTAMP(3))",
      [id, progressId, recordSeal("addendum", owner, id, { author, text })], conn);
    await timeline(owner, record.patient_id, "progress_addendum", progressId, conn);
  });
  res.sendStatus(204);
}));

const events = [
  ["plans", "treatment_plans", "plan", z.object({ goals: shortText(4000), next: shortText(4000) })],
  ["milestones", "clinical_milestones", "milestone", z.object({
    type: z.enum(["milestone", "contact"]), title: shortText(120), text: shortText(4000)
  })]
];
for (const [path, table, kind, schema] of events) {
  workspace.post("/" + path, wrap(async (req, res) => {
    const { sub: owner, name: author } = req.user;
    const { id, patientId, date: effective, ...body } = schema.extend({ id: uuid, patientId: uuid, date }).parse(req.body);
    await transaction(async (conn) => {
      await patientFor(owner, patientId, conn, true);
      await rows(`INSERT INTO ${table}(id,owner_id,patient_id,effective_date,body,created_at) VALUES(?,?,?,?,?,UTC_TIMESTAMP(3))`,
        [id, owner, patientId, effective, recordSeal(kind, owner, id, { author, ...body })], conn);
      await timeline(owner, patientId, kind + "_added", id, conn);
    });
    res.sendStatus(204);
  }));
}

workspace.post("/templates", wrap(async (req, res) => {
  const owner = req.user.sub;
  const { id, name, fields, instructions } = z.object({
    id: uuid, name: shortText(80), fields: z.array(shortText(100)).min(1).max(30), instructions: z.unknown()
  }).parse(req.body);
  check(new Set(fields).size === fields.length, "Cada campo deve ter um nome diferente.", 422);
  const body = { name, fields, instructions: await cleanClinicalText(instructions) };
  await transaction(async (conn) => {
    await rows("INSERT INTO progress_templates VALUES(?,?,?,UTC_TIMESTAMP(3))", [id, owner, recordSeal("template", owner, id, body)], conn);
    await log(owner, "progress_template_created", id, conn);
  });
  res.sendStatus(204);
}));

workspace.post("/attachments", wrap(async (req, res) => {
  const owner = req.user.sub;
  const { id, patientId, appointmentId, title, file } = z.object({
    id: uuid, patientId: uuid, appointmentId: int.optional(), title: shortText(100),
    file: z.string().max(2800000).regex(/^data:application\/pdf;base64,[A-Za-z\d+/]+=*$/)
  }).parse(req.body);
  const data = Buffer.from(file.split(",")[1], "base64");
  check(data.length <= 2000000, "Selecione um PDF de até 2 MB.", 422);
  requirePdf(data);
  await transaction(async (conn) => {
    await patientFor(owner, patientId, conn, true);
    if (appointmentId) {
      const visit = await appointmentFor(owner, appointmentId, conn, true);
      check(visit?.patientId === patientId);
    }
    await rows(`INSERT INTO clinical_attachments VALUES(?,?,?,?,?,?,UTC_TIMESTAMP(3))`,
      [id, owner, patientId, appointmentId || null, recordSeal("attachment-meta", owner, id, { title }),
        recordSeal("attachment", owner, id, file.split(",")[1])], conn);
    await timeline(owner, patientId, "workspace_attachment_created", id, conn);
  });
  res.sendStatus(204);
}));

workspace.get("/attachments/:id", wrap(async (req, res) => {
  const id = uuid.parse(req.params.id);
  const owner = req.user.sub;
  const row = await transaction(async (conn) => {
    const attachment = await one("SELECT patient_id,body FROM clinical_attachments WHERE id=? AND owner_id=?", [id, owner], conn);
    check(attachment);
    await patientFor(owner, attachment.patient_id, conn);
    await log(owner, "workspace_attachment_download", id, conn);
    return attachment;
  });
  res.type("application/pdf").attachment("documento.pdf").send(Buffer.from(openRecord("attachment", owner, id, row.body), "base64"));
}));
