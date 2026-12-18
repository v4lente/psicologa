import { check, features, localDay, log, one, patientFor, reveal, rows } from "./common.js";
import { readReportBody } from "./patients.js";

export const stamp = (value) => value == null ? null : Math.round(Number(value) * 1000);
export const clinicalContext = (kind, owner, id) => "v4:" + kind + ":" + owner + ":" + id;
export const openRecord = (kind, owner, id, value) => reveal(value, clinicalContext(kind, owner, id));

const ownAppointments = `FROM appointments a
 LEFT JOIN clinical_sessions s ON s.appointment_id=a.id AND s.owner_id=a.owner_id
 WHERE a.owner_id=? AND (a.patient_id IS NULL OR EXISTS(
   SELECT 1 FROM patient_professionals p WHERE p.owner_id=a.owner_id AND p.patient_id=a.patient_id
 ))`;
const appointmentSelect = `SELECT a.id,a.patient_id AS patientId,a.patient_name AS guest,a.email,
 DATE_FORMAT(a.date,'%Y-%m-%d') AS date,TIME_FORMAT(a.start_time,'%H:%i') AS time,
 TIMESTAMPDIFF(MINUTE,a.start_time,a.end_time) AS minutes,
 COALESCE(s.state,a.status) AS status,a.status AS bookingStatus,
 COALESCE(a.clinical_modality,IF(a.google_meet_link IS NULL,'Não informada','Online')) AS mode,
 IF(a.status IN ('scheduled','confirmed'),a.google_meet_link,NULL) AS meet,
 a.integration_error AS integrationError,a.return_for AS returnFor,
 TIMESTAMPDIFF(MICROSECOND,'1970-01-01',s.arrived_at)/1000000 AS arrivedAt,
 TIMESTAMPDIFF(MICROSECOND,'1970-01-01',s.started_at)/1000000 AS startedAt,
 TIMESTAMPDIFF(MICROSECOND,'1970-01-01',s.ended_at)/1000000 AS endedAt `;

export function appointmentFor(owner, id, conn, lock = false) {
  return one(appointmentSelect + ownAppointments + " AND a.id=?" + (lock ? " FOR UPDATE" : ""), [owner, id], conn);
}

function appointmentDto(item) {
  const { bookingStatus, ...rest } = item;
  return {
    ...rest, id: String(item.id), returnFor: item.returnFor ? String(item.returnFor) : null,
    arrivedAt: stamp(item.arrivedAt), startedAt: stamp(item.startedAt), endedAt: stamp(item.endedAt)
  };
}

async function patientsFor(owner, conn, { ids, status, identityOnly = false } = {}) {
  if (ids && !ids.length) return [];
  const results = await rows(`SELECT p.id,p.details,l.care,l.archived,p.primary_owner_id,
    DATE_FORMAT(p.created_at,'%Y-%m-%d') AS created
    FROM patients p JOIN patient_professionals l ON l.patient_id=p.id WHERE l.owner_id=?
    ${ids ? `AND p.id IN (${ids.map(() => "?").join(",")})` : ""}
    ${status && status !== "all" ? "AND l.archived=?" : ""}`,
    [owner, ...(ids || []), ...(status && status !== "all" ? [status === "archived"] : [])], conn);
  return results.map((row) => {
    const { name, socialName, birth } = reveal(row.details, "patient:" + row.id);
    const identity = { id: row.id, name, social: socialName, archived: Boolean(row.archived) };
    if (identityOnly) return identity;
    const { status, start, end } = reveal(row.care, "care:" + row.id + ":" + owner);
    return { ...identity, birth, since: start || row.created, start, end, careStatus: status,
      primary: String(row.primary_owner_id) === String(owner),
      status: row.archived ? "Arquivado" : { active: "Em acompanhamento", paused: "Pausado", closed: "Encerrado" }[status] };
  });
}

export async function readPatientPage(owner, { q, status, page, limit }, conn) {
  await log(owner, "workspace_patients_read", null, conn);
  // Names are encrypted. Scope the scan to this professional's links before decrypting for substring search.
  const query = q.trim().toLocaleLowerCase("pt-BR");
  const matches = (await patientsFor(owner, conn, { status })).filter(({ name, social }) =>
    `${name} ${social || ""}`.toLocaleLowerCase("pt-BR").includes(query));
  matches.sort((a, b) => a.name.localeCompare(b.name, "pt-BR") || a.id.localeCompare(b.id));
  const offset = (page - 1) * limit;
  return { items: matches.slice(offset, offset + limit), hasNext: matches.length > offset + limit };
}

const reportStatuses = { draft: "Rascunho", ready: "Aguardando assinatura", signed: "Assinado", delivered: "Entregue" };

async function documentsFor(owner, patientId, conn, { pending = false, from, to } = {}) {
  const reports = !features().clinical ? [] : await rows(`SELECT c.id,c.patient_id AS patientId,c.appointment_id AS appointmentId,
    v.version,${pending ? "NULL AS body" : "v.body"},v.status,DATE_FORMAT(COALESCE(
      (SELECT MIN(e.occurred_at) FROM clinical_audit_events e WHERE e.case_id=c.id AND e.version=v.version),
      c.updated_at
    ),'%Y-%m-%d') AS date,r.released_at AS released
    FROM clinical_cases c JOIN clinical_report_versions v ON v.case_id=c.id AND v.version=c.current_version
    LEFT JOIN clinical_report_releases r ON r.case_id=c.id AND r.version=v.version AND r.revoked_at IS NULL
    WHERE c.owner_id=? AND (c.patient_id IS NULL
    OR EXISTS (SELECT 1 FROM patient_professionals p WHERE p.owner_id=c.owner_id AND p.patient_id=c.patient_id))
    ${patientId ? "AND c.patient_id=?" : ""} ${pending ? "AND v.status='ready' AND r.released_at IS NULL" : ""}
    ${from ? "HAVING date>=?" : ""} ${to ? (from ? "AND date<=?" : "HAVING date<=?") : ""}`,
    [owner, ...(patientId ? [patientId] : []), ...(from ? [from] : []), ...(to ? [to] : [])], conn);
  const attachments = patientId ? await rows(`SELECT id,patient_id AS patientId,appointment_id AS appointmentId,
    TIMESTAMPDIFF(MICROSECOND,'1970-01-01',created_at)/1000000 AS created,metadata
    FROM clinical_attachments WHERE owner_id=? AND patient_id=?
    ${from ? "AND created_at>=DATE_SUB(?, INTERVAL 1 DAY)" : ""} ${to ? "AND created_at<DATE_ADD(?, INTERVAL 2 DAY)" : ""}`,
    [owner, patientId, ...(from ? [from] : []), ...(to ? [to] : [])], conn) : [];
  return [
    ...reports.map(({ body, ...item }) => ({ ...item, appointmentId: item.appointmentId && String(item.appointmentId),
      title: (body && readReportBody({ ...item, body }).label) || "Laudo psicológico",
      status: item.released ? "Disponibilizado" : reportStatuses[item.status], report: true })),
    ...attachments.map((item) => ({ ...item, date: localDay(new Date(stamp(item.created))) }))
      .filter(({ date }) => (!from || date >= from) && (!to || date <= to))
      .map(({ metadata, created, ...item }) => ({ ...item, appointmentId: item.appointmentId && String(item.appointmentId),
        ...openRecord("attachment-meta", owner, item.id, metadata), version: 1, status: "Anexado", attachment: true }))
  ];
}

async function progressFor(owner, patientId, conn, { from, to } = {}) {
  const records = await rows(`SELECT id,patient_id AS patientId,appointment_id AS appointmentId,
    DATE_FORMAT(effective_date,'%Y-%m-%d') AS date,
    TIMESTAMPDIFF(MICROSECOND,'1970-01-01',created_at)/1000000 AS created,
    TIMESTAMPDIFF(MICROSECOND,'1970-01-01',finalized_at)/1000000 AS finalizedAt,revision,
    IF(patient_id=?,body,NULL) AS body FROM clinical_progress c WHERE owner_id=?
    AND EXISTS (SELECT 1 FROM patient_professionals p WHERE p.owner_id=c.owner_id AND p.patient_id=c.patient_id)
    ${patientId ? "AND c.patient_id=?" : ""} ${from ? "AND effective_date>=?" : ""} ${to ? "AND effective_date<=?" : ""}`,
    [patientId || null, owner, ...(patientId ? [patientId] : []), ...(from ? [from] : []), ...(to ? [to] : [])], conn);
  const addenda = patientId ? await rows(`SELECT a.id,a.progress_id AS progressId,a.body,
    TIMESTAMPDIFF(MICROSECOND,'1970-01-01',a.created_at)/1000000 AS created
    FROM clinical_progress_addenda a JOIN clinical_progress p ON p.id=a.progress_id
    WHERE p.owner_id=? AND p.patient_id=? ${from ? "AND p.effective_date>=?" : ""} ${to ? "AND p.effective_date<=?" : ""}
    ORDER BY a.created_at,a.id`, [owner, patientId, ...(from ? [from] : []), ...(to ? [to] : [])], conn) : [];
  return records.map(({ body, created, ...record }) => {
    const details = body ? openRecord("progress", owner, record.id, body) : {};
    return { ...record, ...details, created: localDay(new Date(stamp(created))), appointmentId: record.appointmentId && String(record.appointmentId),
      finalized: Boolean(record.finalizedAt), finalizedOn: stamp(record.finalizedAt),
      addenda: addenda.filter((item) => item.progressId === record.id)
        .map((item) => ({ id: item.id, created: stamp(item.created), ...openRecord("addendum", owner, item.id, item.body) })) };
  });
}

async function patientEvents(table, kind, owner, patientId, conn, { from, to } = {}) {
  if (!patientId) return [];
  const events = await rows(`SELECT id,DATE_FORMAT(effective_date,'%Y-%m-%d') AS date,
    TIMESTAMPDIFF(MICROSECOND,'1970-01-01',created_at)/1000000 AS created,body
    FROM ${table} WHERE owner_id=? AND patient_id=? ${from ? "AND effective_date>=?" : ""} ${to ? "AND effective_date<=?" : ""} ORDER BY created_at,id`,
    [owner, patientId, ...(from ? [from] : []), ...(to ? [to] : [])], conn);
  return events.map(({ body, created, ...item }) => ({ ...item, patientId, created: localDay(new Date(stamp(created))),
    ...openRecord(kind, owner, item.id, body) }));
}

export async function readTemplates(owner, conn) {
  const models = await rows("SELECT id,body FROM progress_templates WHERE owner_id=? ORDER BY created_at,id", [owner], conn);
  return models.map(({ id, body }) => ({ id, ...openRecord("template", owner, id, body) }));
}

export async function readReportShelf(owner, conn) {
  const documents = await documentsFor(owner, null, conn);
  const ids = [...new Set(documents.map(({ patientId }) => patientId).filter(Boolean))];
  await log(owner, "workspace_reports_read", null, conn);
  return { documents, patients: await patientsFor(owner, conn, { ids, identityOnly: true }) };
}

export async function readNotes(owner, appointment, conn) {
  const note = await one(`SELECT n.body,n.revision FROM session_notes n
    JOIN clinical_sessions s ON s.appointment_id=n.appointment_id WHERE s.owner_id=? AND s.appointment_id=?`, [owner, appointment], conn);
  if (note) await log(owner, "workspace_notes_read", appointment, conn);
  return { body: note ? openRecord("notes", owner, String(appointment), note.body) : null, revision: note?.revision || 0 };
}

export async function readSchedule(owner, { day, from, to }, conn) {
  const date = day ? localDay() : null;
  const range = day ? [date, date] : [from, to];
  const visits = await rows(appointmentSelect + ownAppointments + ` AND (a.date BETWEEN ? AND ? OR s.state='inSession'
    ${day ? `OR (COALESCE(s.state,a.status)='completed' AND EXISTS (
      SELECT 1 FROM patient_professionals p WHERE p.owner_id=a.owner_id AND p.patient_id=a.patient_id AND p.archived=0
    ) AND NOT EXISTS (SELECT 1 FROM clinical_progress p WHERE p.appointment_id=a.id AND p.finalized_at IS NOT NULL))` : ""}
    ) ORDER BY a.date,a.start_time`, [owner, ...range], conn);
  const visitIds = visits.map(({ id }) => id);
  const progress = visitIds.length ? await rows(`SELECT id,CAST(appointment_id AS CHAR) AS appointmentId,finalized_at IS NOT NULL AS finalized
    FROM clinical_progress WHERE owner_id=? AND appointment_id IN (${visitIds.map(() => "?").join(",")})`, [owner, ...visitIds], conn) : [];
  if (day) progress.push(...await rows(`SELECT c.id,c.patient_id AS patientId,DATE_FORMAT(c.effective_date,'%Y-%m-%d') AS date
    FROM clinical_progress c JOIN patient_professionals l ON l.patient_id=c.patient_id AND l.owner_id=c.owner_id AND l.archived=0
    WHERE c.owner_id=? AND c.appointment_id IS NULL AND c.finalized_at IS NULL`, [owner], conn));
  const documents = day ? await documentsFor(owner, null, conn, { pending: true }) : [];
  const ids = [...new Set([...visits, ...progress, ...documents].map(({ patientId }) => patientId).filter(Boolean))];
  await log(owner, day ? "workspace_day_read" : "workspace_agenda_read", date || from, conn);
  const appointments = visits.map(appointmentDto).map(({ email, ...visit }) => visit);
  return { day: date, appointments, progress, documents, patients: await patientsFor(owner, conn, { ids, identityOnly: true }) };
}

export async function readWorkspace(owner, { patient, appointment, from, to, view }, conn) {
  let patientId = patient;
  if (appointment) {
    const visit = await appointmentFor(owner, appointment, conn);
    check(visit);
    patientId = visit.patientId;
  }
  if (patientId) await patientFor(owner, patientId, conn);
  await log(owner, appointment ? "workspace_session_read" : patientId ? "workspace_record_read" : "workspace_open",
    appointment || patientId || null, conn);
  if (view === "identity") return { patients: patientId ? await patientsFor(owner, conn, { ids: [patientId] }) : [] };
  const period = { from, to };
  const visits = await rows(appointmentSelect + ownAppointments +
    (patientId ? " AND a.patient_id=?" : appointment ? " AND a.id=?" : "") + (from ? " AND a.date>=?" : "") +
    (to ? " AND a.date<=?" : "") + " ORDER BY a.date,a.start_time",
    [owner, ...(patientId || appointment ? [patientId || appointment] : []), ...(from ? [from] : []), ...(to ? [to] : [])], conn);
  const note = appointment && !view && await readNotes(owner, appointment, conn);
  return {
    patients: await patientsFor(owner, conn, { ids: patientId ? [patientId] : appointment ? [] : undefined }),
    appointments: visits.map(appointmentDto),
    progress: appointment && !patientId ? [] : await progressFor(owner, patientId, conn, period),
    documents: appointment && !patientId ? [] : await documentsFor(owner, patientId, conn, period),
    plans: await patientEvents("treatment_plans", "plan", owner, patientId, conn, period),
    milestones: await patientEvents("clinical_milestones", "milestone", owner, patientId, conn, period),
    notes: note?.body ? { [appointment]: note.body } : {},
    noteRevisions: note?.body ? { [appointment]: note.revision } : {},
    templates: view ? [] : await readTemplates(owner, conn)
  };
}
