import { publicOwner, transaction, one, rows, timeline, patientFor, check, env } from "../platform/common.js";
import { db } from "../../config/db.js";
import { AppError } from "../../shared/errors/AppError.js";
import { ensureSlotIsAvailable } from "../availability/availability.service.js";
import {
  cancelGoogleCalendarEventForAppointment, createGoogleCalendarEventForAppointment
} from "../integrations/google/google.service.js";
import { sendAppointmentWhatsappMessage } from "../integrations/whatsapp/whatsapp.service.js";

export async function createAppointment(payload, scope) {
  const owner = scope?.owner ?? (await publicOwner());
  const clinical = scope?.workspace;
  const { slot, result } = await transaction(async (conn) => {
    if (owner) await one("SELECT owner_id FROM clinical_profiles WHERE owner_id=? FOR UPDATE", [owner], conn);
    if (scope) await patientFor(owner, scope.patient, conn, true);
    if (clinical?.returnFor) {
      const source = await one("SELECT patient_id FROM appointments WHERE id=? AND owner_id=?", [clinical.returnFor, owner], conn);
      check(source?.patient_id === scope.patient);
    }
    if (clinical?.replaces) {
      const prior = await one(`SELECT a.patient_id,a.status,s.state FROM appointments a
        LEFT JOIN clinical_sessions s ON s.appointment_id=a.id WHERE a.id=? AND a.owner_id=? FOR UPDATE`,
        [clinical.replaces, owner], conn);
      check(prior && (!prior.patient_id || prior.patient_id === scope.patient));
      check(!["waiting", "inSession", "completed"].includes(prior.state || prior.status),
        "Resolva o atendimento antes de reagendar.", 409);
      if (prior.status !== "cancelled") {
        await rows("UPDATE appointments SET status='cancelled' WHERE id=?", [clinical.replaces], conn);
        if (prior.patient_id) await timeline(owner, scope.patient, "cancelled", clinical.replaces, conn);
      }
    }
    const slot = await ensureSlotIsAvailable(payload.date, payload.startTime, owner, conn);
    const [result] = await conn.execute(
      "INSERT INTO appointments(patient_name,email,phone,date,start_time,end_time,status" +
        (owner ? ",owner_id,patient_id" : "") +
        ") VALUES(?,?,?,?,?,?,'scheduled'" +
        (owner ? ",?,?" : "") +
        ")",
      [
        payload.patientName,
        payload.email,
        payload.phone,
        payload.date,
        payload.startTime,
        slot.endTime,
        ...(owner ? [owner, scope?.patient || null] : [])
      ]
    );
    if (clinical) await rows("UPDATE appointments SET clinical_modality=?,return_for=? WHERE id=?",
      [clinical.mode, clinical.returnFor || null, result.insertId], conn);
    if (scope) await timeline(owner, scope.patient, "scheduled", result.insertId, conn);
    return { slot, result };
  });
  const appointment = {
    owner,
    mode: clinical?.mode,
    id: result.insertId,
    patientName: payload.patientName,
    email: payload.email,
    phone: payload.phone,
    date: payload.date,
    startTime: payload.startTime,
    endTime: slot.endTime
  };
  if (clinical?.replaces) await removeCancelledAppointmentEvent(owner, clinical.replaces);

  let googleResult = {
    status: "not_configured",
    eventId: null,
    meetLink: null,
    error: null
  };
  try {
    googleResult = await createGoogleCalendarEventForAppointment(appointment);
  } catch (error) {
    googleResult = {
      status: "failed",
      eventId: null,
      meetLink: null,
      error: error?.message || "Falha ao criar evento no Google Calendar"
    };
  }

  let whatsappResult = {
    status: "not_configured",
    messageId: null,
    error: null
  };
  try {
    if (appointment.phone) {
      whatsappResult = await sendAppointmentWhatsappMessage({
        ...appointment,
        meetLink: googleResult.meetLink
      });
    }
  } catch (error) {
    whatsappResult = {
      status: "failed",
      messageId: null,
      error: error?.message || "Falha ao enviar mensagem no WhatsApp"
    };
  }

  await db.query(
    `
      UPDATE appointments
      SET
        google_event_id = ?,
        google_meet_link = ?,
        google_calendar_status = ?,
        whatsapp_message_id = ?,
        whatsapp_status = ?,
        integration_error = ?,
        updated_at = NOW()
      WHERE id = ?
    `,
    [
      googleResult.eventId,
      googleResult.meetLink,
      googleResult.status,
      whatsappResult.messageId,
      whatsappResult.status,
      [
        googleResult.status === "failed" ? "Falha no calendário." : "",
        whatsappResult.status === "failed" ? "Falha na notificação." : ""
      ]
        .filter(Boolean)
        .join(" ") || null,
      result.insertId
    ]
  );
  if (env.workspace && googleResult.eventId) await removeCancelledAppointmentEvent(owner, result.insertId);

  return {
    id: result.insertId,
    meetLink: googleResult.meetLink,
    googleCalendarStatus: googleResult.status,
    whatsappStatus: whatsappResult.status
  };
}

export async function removeCancelledAppointmentEvent(owner, id) {
  const appointment = await one("SELECT google_event_id FROM appointments WHERE id=? AND owner_id=? AND status='cancelled'", [id, owner]);
  if (!appointment?.google_event_id) return;
  try {
    await cancelGoogleCalendarEventForAppointment(owner, appointment.google_event_id);
    await rows("UPDATE appointments SET google_meet_link=NULL,google_event_id=NULL WHERE id=? AND owner_id=? AND status='cancelled'",
      [id, owner]);
  } catch {
    await rows("UPDATE appointments SET integration_error=? WHERE id=? AND owner_id=? AND status='cancelled'",
      ["Falha ao cancelar evento no Google Calendar.", id, owner]);
  }
}

export async function listAppointments({ owner, dateFrom, dateTo, status }) {
  const filters = [];
  const params = [];
  if (owner) {
    filters.push("owner_id=?");
    params.push(owner);
  }

  if (dateFrom) {
    filters.push("date >= ?");
    params.push(dateFrom);
  }
  if (dateTo) {
    filters.push("date <= ?");
    params.push(dateTo);
  }
  if (status) {
    filters.push("status = ?");
    params.push(status);
  }

  const whereSql = filters.length > 0 ? `WHERE ${filters.join(" AND ")}` : "";
  const [rows] = await db.query(
    `
      SELECT
        id,
        patient_name AS patientName,
        email,
        phone,
        notes,
        date,
        TIME_FORMAT(start_time, '%H:%i') AS startTime,
        TIME_FORMAT(end_time, '%H:%i') AS endTime,
        google_event_id AS googleEventId,
        google_meet_link AS googleMeetLink,
        google_calendar_status AS googleCalendarStatus,
        whatsapp_message_id AS whatsappMessageId,
        whatsapp_status AS whatsappStatus,
        integration_error AS integrationError,
        status,
        created_at AS createdAt
      FROM appointments
      ${whereSql}
      ORDER BY date DESC, start_time DESC
    `,
    params
  );

  return rows;
}

export async function updateAppointmentStatus(id, status, owner) {
  await transaction(async (conn) => {
    if (owner && env.workspace) {
      await one("SELECT owner_id FROM clinical_profiles WHERE owner_id=? FOR UPDATE", [owner], conn);
      const appointment = await one("SELECT patient_id FROM appointments WHERE id=? AND owner_id=?", [id, owner], conn);
      check(appointment, "Agendamento não encontrado.");
      if (appointment.patient_id) await patientFor(owner, appointment.patient_id, conn, true);
      check(!(await one("SELECT 1 FROM clinical_sessions WHERE appointment_id=? AND owner_id=?", [id, owner], conn)),
        "Atualize a situação deste atendimento pela área de trabalho V4.", 409);
    }
    if (owner && status !== "cancelled") {
      await one("SELECT owner_id FROM clinical_profiles WHERE owner_id=? FOR UPDATE", [owner], conn);
      const conflicts = await one(
        "SELECT 1 FROM appointments a JOIN appointments b ON a.owner_id=b.owner_id AND a.date=b.date AND a.id<>b.id WHERE a.id=? AND a.owner_id=? AND b.status<>'cancelled' AND a.start_time<b.end_time AND b.start_time<a.end_time LIMIT 1",
        [id, owner],
        conn
      );
      if (conflicts) throw new AppError("Já existe uma consulta neste horário.", 409);
    }
    const [result] = await conn.execute(
      "UPDATE appointments SET status=?,updated_at=NOW() WHERE id=?" + (owner ? " AND owner_id=?" : ""),
      owner ? [status, id, owner] : [status, id]
    );
    if (!result.affectedRows) throw new AppError("Agendamento não encontrado.", 404);
    if (owner) {
      const a = await one("SELECT patient_id FROM appointments WHERE id=? AND owner_id=?", [id, owner], conn);
      if (a?.patient_id) await timeline(owner, a.patient_id, status, id, conn);
    }
  });
}
