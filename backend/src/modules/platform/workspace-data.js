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

async function patientsFor(owner, conn) {
  const results = await rows(`SELECT p.id,p.details,l.care,l.archived,p.primary_owner_id,
    DATE_FORMAT(p.created_at,'%Y-%m-%d') AS created
    FROM patients p JOIN patient_professionals l ON l.patient_id=p.id WHERE l.owner_id=?`, [owner], conn);
  return results.map((row) => {
    const { name, socialName, birth, email, phone, cpf, education, address } = reveal(row.details, "patient:" + row.id);
    const { status, start, end } = reveal(row.care, "care:" + row.id + ":" + owner);
    return { id: row.id, name, social: socialName, birth, email, phone, cpf, education, address, since: start || row.created,
      start, end, careStatus: status, archived: Boolean(row.archived), primary: String(row.primary_owner_id) === String(owner),
      status: row.archived ? "Arquivado" : { active: "Em acompanhamento", paused: "Pausado", closed: "Encerrado" }[status] };
  });
}

const reportStatuses = { draft: "Rascunho", ready: "Aguardando assinatura", signed: "Assinado", delivered: "Entregue" };

async function documentsFor(owner, patientId, conn) {
  const reports = !features().clinical ? [] : await rows(`SELECT c.id,c.patient_id AS patientId,c.appointment_id AS appointmentId,
    v.version,v.body,v.status,DATE_FORMAT(COALESCE(
      (SELECT MIN(e.occurred_at) FROM clinical_audit_events e WHERE e.case_id=c.id AND e.version=v.version),
      c.updated_at
    ),'%Y-%m-%d') AS date,r.released_at AS released
    FROM clinical_cases c JOIN clinical_report_versions v ON v.case_id=c.id AND v.version=c.current_version
    LEFT JOIN clinical_report_releases r ON r.case_id=c.id AND r.version=v.version AND r.revoked_at IS NULL
    WHERE c.owner_id=? AND c.patient_id IS NOT NULL
    AND EXISTS (SELECT 1 FROM patient_professionals p WHERE p.owner_id=c.owner_id AND p.patient_id=c.patient_id)`, [owner], conn);
  const attachments = patientId ? await rows(`SELECT id,patient_id AS patientId,appointment_id AS appointmentId,
    TIMESTAMPDIFF(MICROSECOND,'1970-01-01',created_at)/1000000 AS created,metadata
    FROM clinical_attachments WHERE owner_id=? AND patient_id=?`, [owner, patientId], conn) : [];
  return [
    ...reports.map(({ body, ...item }) => ({ ...item, appointmentId: item.appointmentId && String(item.appointmentId),
      title: readReportBody({ ...item, body }).label || "Laudo psicológico",
      status: item.released ? "Disponibilizado" : reportStatuses[item.status], report: true })),
    ...attachments.map(({ metadata, created, ...item }) => ({ ...item, date: localDay(new Date(stamp(created))), appointmentId: item.appointmentId && String(item.appointmentId),
      ...openRecord("attachment-meta", owner, item.id, metadata), version: 1, status: "Anexado", attachment: true }))
  ];
}

async function progressFor(owner, patientId, conn) {
  const records = await rows(`SELECT id,patient_id AS patientId,appointment_id AS appointmentId,
    DATE_FORMAT(effective_date,'%Y-%m-%d') AS date,
    TIMESTAMPDIFF(MICROSECOND,'1970-01-01',created_at)/1000000 AS created,
    TIMESTAMPDIFF(MICROSECOND,'1970-01-01',finalized_at)/1000000 AS finalizedAt,revision,
    IF(patient_id=?,body,NULL) AS body FROM clinical_progress c WHERE owner_id=?
    AND EXISTS (SELECT 1 FROM patient_professionals p WHERE p.owner_id=c.owner_id AND p.patient_id=c.patient_id)`, [patientId || null, owner], conn);
  const addenda = patientId ? await rows(`SELECT a.id,a.progress_id AS progressId,a.body,
    TIMESTAMPDIFF(MICROSECOND,'1970-01-01',a.created_at)/1000000 AS created
    FROM clinical_progress_addenda a JOIN clinical_progress p ON p.id=a.progress_id
    WHERE p.owner_id=? AND p.patient_id=? ORDER BY a.created_at,a.id`, [owner, patientId], conn) : [];
  return records.map(({ body, created, ...record }) => {
    const details = body ? openRecord("progress", owner, record.id, body) : {};
    return { ...record, ...details, created: localDay(new Date(stamp(created))), appointmentId: record.appointmentId && String(record.appointmentId),
      finalized: Boolean(record.finalizedAt), finalizedOn: stamp(record.finalizedAt),
      addenda: addenda.filter((item) => item.progressId === record.id)
        .map((item) => ({ id: item.id, created: stamp(item.created), ...openRecord("addendum", owner, item.id, item.body) })) };
  });
}

async function patientEvents(table, kind, owner, patientId, conn) {
  if (!patientId) return [];
  const events = await rows(`SELECT id,DATE_FORMAT(effective_date,'%Y-%m-%d') AS date,
    TIMESTAMPDIFF(MICROSECOND,'1970-01-01',created_at)/1000000 AS created,body
    FROM ${table} WHERE owner_id=? AND patient_id=? ORDER BY created_at,id`,
    [owner, patientId], conn);
  return events.map(({ body, created, ...item }) => ({ ...item, patientId, created: localDay(new Date(stamp(created))),
    ...openRecord(kind, owner, item.id, body) }));
}

export async function readWorkspace(owner, { patient, appointment }, conn) {
  let patientId = patient;
  if (appointment) {
    const visit = await appointmentFor(owner, appointment, conn);
    check(visit);
    patientId = visit.patientId;
  }
  if (patientId) await patientFor(owner, patientId, conn);
  await log(owner, appointment ? "workspace_session_read" : patientId ? "workspace_record_read" : "workspace_open",
    appointment || patientId || null, conn);
  const visits = await rows(appointmentSelect + ownAppointments + " ORDER BY a.date,a.start_time", [owner], conn);
  const note = appointment && await one(`SELECT n.body,n.revision FROM session_notes n
    JOIN clinical_sessions s ON s.appointment_id=n.appointment_id WHERE s.owner_id=? AND s.appointment_id=?`, [owner, appointment], conn);
  if (note) await log(owner, "workspace_notes_read", appointment, conn);
  const models = await rows("SELECT id,body FROM progress_templates WHERE owner_id=? ORDER BY created_at,id", [owner], conn);
  return {
    patients: await patientsFor(owner, conn), appointments: visits.map(appointmentDto),
    progress: await progressFor(owner, patientId, conn), documents: await documentsFor(owner, patientId, conn),
    plans: await patientEvents("treatment_plans", "plan", owner, patientId, conn),
    milestones: await patientEvents("clinical_milestones", "milestone", owner, patientId, conn),
    notes: note ? { [appointment]: openRecord("notes", owner, appointment, note.body) } : {},
    noteRevisions: note ? { [appointment]: note.revision } : {},
    templates: models.map(({ id, body }) => ({ id, ...openRecord("template", owner, id, body) }))
  };
}
