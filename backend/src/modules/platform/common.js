import { randomBytes, createHash } from "node:crypto";
import { z } from "zod";
import { env } from "../../config/env.js";
import { db } from "../../config/db.js";
import { AppError } from "../../shared/errors/AppError.js";
import { clinicDateTime } from "../../shared/utils/time.js";
import { decodeClinicalKey, encrypt, decrypt } from "../clinical-documents/clinical.domain.js";
export { db, env, AppError, z };
export { transaction } from "../../shared/db/transaction.js";
export { asyncHandler as wrap } from "../../shared/utils/asyncHandler.js";
export const uuid = z.string().uuid(),
  int = z.coerce.number().int().positive().safe();
export const digest = (v) => createHash("sha256").update(v).digest();
export const secret = () => randomBytes(32).toString("base64url");
const key = env.platform ? decodeClinicalKey(process.env.CLINICAL_ENCRYPTION_KEY) : null;
export const seal = (value, context) => encrypt(key, JSON.stringify(value), "v3:" + context);
export const reveal = (value, context) => JSON.parse(decrypt(key, value, "v3:" + context));
export function check(ok, message = "Registro não encontrado.", status = 404) {
  if (!ok) throw new AppError(message, status);
}
export async function rows(sql, args = [], conn = db) {
  return (await conn.execute(sql, args))[0];
}
export async function one(sql, args = [], conn = db) {
  return (await rows(sql, args, conn))[0];
}
export function log(actor, action, target = null, conn = db) {
  return rows(
    "INSERT INTO security_audit_events(actor,action,target) VALUES(?,?,?)",
    [actor, action, target],
    conn
  );
}
export async function timeline(owner, patient, action, ref = null, conn = db, actor = owner) {
  await rows(
    "INSERT INTO patient_timeline_events(owner_id,patient_id,action,reference_id) VALUES(?,?,?,?)",
    [owner, patient, action, ref],
    conn
  );
  await log(actor, action, ref || patient, conn);
}
export async function patientFor(owner, id, conn = db, write = false, lock = write) {
  // Lock the shared patient before the individual link to serialize archive and clinical writes.
  const row = await one(
    `SELECT p.details,p.primary_owner_id,p.archived AS all_archived FROM patients p WHERE p.id=?
     AND EXISTS (SELECT 1 FROM patient_professionals WHERE patient_id=p.id AND owner_id=?)` +
      (lock ? " FOR UPDATE" : ""),
    [uuid.parse(id), owner],
    conn
  );
  check(row);
  const link = await one(
    "SELECT care,archived FROM patient_professionals WHERE patient_id=? AND owner_id=?" +
      (lock ? " FOR UPDATE" : ""),
    [id, owner],
    conn
  );
  check(link);
  check(!write || !link.archived, "Acompanhamento arquivado.", 409);
  const primary = String(row.primary_owner_id) === String(owner);
  return {
    ...reveal(row.details, "patient:" + id),
    ...reveal(link.care, "care:" + id + ":" + owner),
    id,
    archived: !!link.archived,
    primary,
    ...(primary ? { portalAvailable: !row.all_archived } : {})
  };
}
export async function publicOwner() {
  if (!env.platform) return null;
  const row = await one(
    "SELECT u.id FROM users u JOIN clinical_profiles c ON u.id=c.owner_id JOIN platform_accounts a ON a.user_id=u.id WHERE u.email=? AND a.active=1",
    [env.adminEmail]
  );
  check(row, "Agenda indisponível.", 503);
  return row.id;
}
export function localDay(date = new Date()) {
  return clinicDateTime(date).slice(0, 10);
}
export function age(birth, date = localDay()) {
  return Number(date.slice(0, 4)) - Number(birth.slice(0, 4)) - Number(date.slice(5) < birth.slice(5));
}
export const features = () => ({
  platform: env.platform,
  workspace: env.workspace,
  portal: env.platform && env.portal,
  templates: env.platform && env.templates,
  clinical: process.env.CLINICAL_DOCUMENTS_ENABLED === "true"
});
export const requireRole =
  (...roles) =>
  (req, res, next) => {
    if (!(req.user?.roles || [req.user?.role]).some((r) => roles.includes(r)))
      throw new AppError("Acesso restrito.", 403);
    next();
  };
