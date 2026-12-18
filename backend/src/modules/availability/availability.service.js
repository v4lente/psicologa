import { publicOwner } from "../platform/common.js";
import dayjs from "dayjs";
import { db } from "../../config/db.js";
import { AppError } from "../../shared/errors/AppError.js";
import { clinicDateTime, clinicTimeZone, minutesToTime, timeToMinutes } from "../../shared/utils/time.js";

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

function calendarDay(date) {
  const parsed = dayjs(date, "YYYY-MM-DD", true);
  if (!parsed.isValid() || parsed.format("YYYY-MM-DD") !== date) {
    throw new AppError("Data invalida", 422);
  }

  return parsed;
}

async function activeRules(conn, owner, weekday, lock = false) {
  const [rules] = await conn.query(`SELECT weekday,TIME_FORMAT(start_time,'%H:%i') AS startTime,
    TIME_FORMAT(end_time,'%H:%i') AS endTime,slot_minutes AS slotMinutes
    FROM availabilities WHERE is_active=1 ${owner ? "AND owner_id=?" : ""}
    ${weekday === undefined ? "" : "AND weekday=?"} ORDER BY start_time,end_time,id ${lock ? "FOR UPDATE" : ""}`,
    [...(owner ? [owner] : []), ...(weekday === undefined ? [] : [weekday])]);
  return rules;
}

async function reservedVisits(conn, owner, from, to = from, lock = false) {
  const [visits] = await conn.query(`SELECT DATE_FORMAT(date,'%Y-%m-%d') AS date,
    TIME_FORMAT(start_time,'%H:%i') AS startTime,TIME_FORMAT(end_time,'%H:%i') AS endTime
    FROM appointments WHERE date BETWEEN ? AND ? AND status<>'cancelled'
    ${owner ? "AND owner_id=?" : ""} ${lock ? "FOR UPDATE" : ""}`, owner ? [from, to, owner] : [from, to]);
  return visits;
}

function buildSlots(date, rules, appointments, now, includeBooked) {
  const slots = new Map();
  for (const rule of rules) {
    let pointer = timeToMinutes(rule.startTime);
    const limit = timeToMinutes(rule.endTime);
    while (pointer + rule.slotMinutes <= limit) {
      const startTime = minutesToTime(pointer);
      const endTime = minutesToTime(pointer + rule.slotMinutes);
      const isPast = `${date} ${startTime}:00` <= now;
      const isBooked = appointments.some((a) => a.startTime < endTime && a.endTime > startTime);
      const isAvailable = !isPast && !isBooked;
      if (!slots.has(startTime)) {
        slots.set(startTime, { startTime, endTime, isAvailable });
      }
      pointer += rule.slotMinutes;
    }
  }

  return [...slots.values()].filter((slot) => includeBooked || slot.isAvailable)
    .sort((a, b) => a.startTime.localeCompare(b.startTime));
}

export async function getSlotsByDate(date, includeBooked = true, owner, conn = db, lock = false) {
  if (owner === undefined) owner = await publicOwner();
  const weekday = calendarDay(date).day();
  const rules = await activeRules(conn, owner, weekday, lock);
  if (!rules.length) return [];
  const appointments = await reservedVisits(conn, owner, date, date, lock);
  return buildSlots(date, rules, appointments, clinicDateTime(), includeBooked);
}

export async function getBookingCalendar(month) {
  const now = clinicDateTime();
  const today = now.slice(0, 10);
  const first = calendarDay(month + "-01");
  const start = first.isAfter(calendarDay(today)) ? first : calendarDay(today);
  const horizon = start.add(61, "day");
  const owner = await publicOwner();
  const [rules, visits] = await Promise.all([
    activeRules(db, owner), reservedVisits(db, owner, start.format("YYYY-MM-DD"), horizon.format("YYYY-MM-DD"))
  ]);
  const availableDays = [];
  let nextAvailable = null;
  for (let cursor = start; !cursor.isAfter(horizon); cursor = cursor.add(1, "day")) {
    const date = cursor.format("YYYY-MM-DD");
    const [slot] = buildSlots(date, rules.filter((rule) => rule.weekday === cursor.day()),
      visits.filter((visit) => visit.date === date), now, false);
    if (!slot) continue;
    nextAvailable ??= { date, startTime: slot.startTime };
    if (date.startsWith(month + "-")) availableDays.push(date);
    else if (date > first.endOf("month").format("YYYY-MM-DD")) break;
  }
  return { today, timeZone: clinicTimeZone, availableDays, nextAvailable };
}

export async function ensureSlotIsAvailable(date, startTime, owner, conn) {
  const slots = await getSlotsByDate(date, true, owner, conn, !owner);
  const slot = slots.find((item) => item.startTime === startTime);
  if (!slot || !slot.isAvailable) {
    throw new AppError("Horario indisponivel", 409);
  }
  return slot;
}
