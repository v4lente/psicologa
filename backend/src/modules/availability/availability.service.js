import { publicOwner } from "../platform/common.js";
import dayjs from "dayjs";
import { db } from "../../config/db.js";
import { AppError } from "../../shared/errors/AppError.js";
import { minutesToTime, timeToMinutes } from "../../shared/utils/time.js";

export async function listAdminAvailabilities(owner) {
  const [rows] = await db.query(
    "SELECT id, weekday, TIME_FORMAT(start_time, '%H:%i') AS startTime, TIME_FORMAT(end_time, '%H:%i') AS endTime, slot_minutes AS slotMinutes, is_active AS isActive FROM availabilities " +
      (owner ? "WHERE owner_id=? " : "") +
      "ORDER BY weekday, start_time",
    owner ? [owner] : []
  );
  return rows;
}

export async function listPublicAvailabilities() {
  const owner = await publicOwner();
  const [rows] = await db.query(
    "SELECT id, weekday, TIME_FORMAT(start_time, '%H:%i') AS startTime, TIME_FORMAT(end_time, '%H:%i') AS endTime, slot_minutes AS slotMinutes FROM availabilities WHERE is_active = 1 " +
      (owner ? "AND owner_id=? " : "") +
      "ORDER BY weekday, start_time",
    owner ? [owner] : []
  );
  return rows;
}

export async function createAvailability(payload, owner) {
  const [result] = await db.query(
    "INSERT INTO availabilities (weekday, start_time, end_time, slot_minutes, is_active" +
      (owner ? ",owner_id" : "") +
      ") VALUES (?, ?, ?, ?, ?" +
      (owner ? ",?" : "") +
      ")",
    [
      payload.weekday,
      payload.startTime,
      payload.endTime,
      payload.slotMinutes,
      payload.isActive ? 1 : 0,
      ...(owner ? [owner] : [])
    ]
  );
  return { id: result.insertId };
}

export async function updateAvailability(id, payload, owner) {
  const [result] = await db.query(
    "UPDATE availabilities SET weekday = ?, start_time = ?, end_time = ?, slot_minutes = ?, is_active = ?, updated_at = NOW() WHERE id = ?" +
      (owner ? " AND owner_id=?" : ""),
    [
      payload.weekday,
      payload.startTime,
      payload.endTime,
      payload.slotMinutes,
      payload.isActive ? 1 : 0,
      id,
      ...(owner ? [owner] : [])
    ]
  );
  if (result.affectedRows === 0) {
    throw new AppError("Disponibilidade nao encontrada", 404);
  }
}

export async function deleteAvailability(id, owner) {
  const [result] = await db.query(
    "DELETE FROM availabilities WHERE id = ?" + (owner ? " AND owner_id=?" : ""),
    owner ? [id, owner] : [id]
  );
  if (result.affectedRows === 0) {
    throw new AppError("Disponibilidade nao encontrada", 404);
  }
}

export async function getSlotsByDate(date, includeBooked = true, owner, conn = db) {
  if (owner === undefined) owner = await publicOwner();
  const parsed = dayjs(date, "YYYY-MM-DD", true);
  if (!parsed.isValid() || parsed.format("YYYY-MM-DD") !== date) {
    throw new AppError("Data invalida", 422);
  }

  const weekday = parsed.day();
  const [rules] = await conn.query(
    "SELECT TIME_FORMAT(start_time, '%H:%i') AS startTime, TIME_FORMAT(end_time, '%H:%i') AS endTime, slot_minutes AS slotMinutes FROM availabilities WHERE weekday = ? AND is_active = 1 " +
      (owner ? "AND owner_id=? " : "") +
      "ORDER BY start_time",
    owner ? [weekday, owner] : [weekday]
  );

  if (rules.length === 0) {
    return [];
  }

  const [appointments] = await conn.query(
    "SELECT TIME_FORMAT(start_time, '%H:%i') AS startTime,TIME_FORMAT(end_time,'%H:%i') AS endTime FROM appointments WHERE date = ? " +
      (owner ? "AND owner_id=? AND status<>'cancelled'" : "AND status IN ('scheduled','confirmed')"),
    owner ? [date, owner] : [date]
  );

  const now = owner
    ? dayjs(
        new Intl.DateTimeFormat("sv-SE", {
          timeZone: "America/Sao_Paulo",
          dateStyle: "short",
          timeStyle: "medium"
        }).format(new Date())
      )
    : dayjs();
  const slots = [];
  for (const rule of rules) {
    let pointer = timeToMinutes(rule.startTime);
    const limit = timeToMinutes(rule.endTime);
    while (pointer + rule.slotMinutes <= limit) {
      const startTime = minutesToTime(pointer);
      const endTime = minutesToTime(pointer + rule.slotMinutes);
      const slotDateTime = dayjs(`${date} ${startTime}`);
      const isPast = slotDateTime.isBefore(now);
      const isBooked = appointments.some((a) => a.startTime < endTime && a.endTime > startTime);
      const isAvailable = !isPast && !isBooked;
      if ((includeBooked || isAvailable) && !slots.some((s) => s.startTime === startTime)) {
        slots.push({ startTime, endTime, isAvailable });
      }
      pointer += rule.slotMinutes;
    }
  }

  return slots;
}

export async function ensureSlotIsAvailable(date, startTime, owner, conn) {
  const slots = await getSlotsByDate(date, true, owner, conn);
  const slot = slots.find((item) => item.startTime === startTime);
  if (!slot || !slot.isAvailable) {
    throw new AppError("Horario indisponivel", 409);
  }
  return slot;
}
