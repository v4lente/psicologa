import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { db } from "../config/db.js";
import { env } from "../config/env.js";
import { migratePatientCare } from "./migrate-patient-care.js";

export async function migratePlatform({ includePatientCare = true } = {}) {
  const [[owner]] = await db.query(
    "SELECT u.id FROM users u JOIN clinical_profiles p ON p.owner_id=u.id WHERE u.email=? AND u.role='admin'",
    [env.adminEmail]
  );
  if (!owner)
    throw Error(
      "Vincule o administrador da agenda pública a um perfil clínico verificado antes da migração."
    );
  const sql = await readFile(
    new URL("../../database/migrations/20261215_platform.sql", import.meta.url),
    "utf8"
  );
  for (const statement of sql
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean))
    await db.query(statement);
  await db.query(
    "ALTER TABLE users MODIFY role ENUM('admin','professional','patient') NOT NULL DEFAULT 'patient'"
  );
  await db.query("INSERT IGNORE INTO user_roles SELECT id, role FROM users");
  await db.query("INSERT IGNORE INTO user_roles SELECT owner_id,'professional' FROM clinical_profiles");
  await db.query("INSERT IGNORE INTO platform_accounts(user_id) SELECT id FROM users");
  for (const [table, column, type] of [
    ["availabilities", "owner_id", "BIGINT UNSIGNED"],
    ["appointments", "owner_id", "BIGINT UNSIGNED"],
    ["appointments", "patient_id", "CHAR(36)"],
    ["clinical_cases", "patient_id", "CHAR(36)"],
    ["clinical_cases", "appointment_id", "BIGINT UNSIGNED"],
    ["clinical_report_versions", "template_id", "CHAR(36)"],
    ["clinical_report_versions", "template_version", "INT UNSIGNED"]
  ]) {
    const [found] = await db.query(
      "SELECT 1 FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name=? AND column_name=?",
      [table, column]
    );
    if (!found.length)
      await db.query("ALTER TABLE " + table + " ADD COLUMN " + column + " " + type + " NULL");
  }
  for (const table of ["availabilities", "appointments"]) {
    await db.query("UPDATE " + table + " SET owner_id=? WHERE owner_id IS NULL", [owner.id]);
    await db.query(
      "ALTER TABLE " + table + " MODIFY owner_id BIGINT UNSIGNED NOT NULL DEFAULT " + Number(owner.id)
    );
  }
  for (const [table, name, cols] of [
    ["appointments", "ix_owner_patient", "owner_id,patient_id,date"],
    ["clinical_cases", "ix_owner_patient", "owner_id,patient_id"],
    ["availabilities", "ix_owner_weekday", "owner_id,weekday"],
    ["patient_professionals", "ix_professional", "owner_id,patient_id"],
    ["clinical_report_releases", "ix_patient_release", "patient_id,revoked_at"]
  ]) {
    const [existing] = await db.query("SHOW INDEX FROM " + table + " WHERE Key_name=?", [name]);
    if (!existing.length) await db.query("ALTER TABLE " + table + " ADD INDEX " + name + "(" + cols + ")");
  }
  const [reserved] = await db.query("SHOW COLUMNS FROM appointments LIKE 'reserved_start'");
  if (!reserved.length)
    await db.query(
      "ALTER TABLE appointments ADD COLUMN reserved_start TIME GENERATED ALWAYS AS (IF(status='cancelled',NULL,start_time)) STORED"
    );
  const [ix] = await db.query("SHOW INDEX FROM appointments WHERE Key_name='uk_appointments_slot'");
  if (!ix.some((row) => row.Column_name === "reserved_start")) {
    await db.query(
      "ALTER TABLE appointments " +
        (ix.length ? "DROP INDEX uk_appointments_slot, " : "") +
        "ADD UNIQUE KEY uk_appointments_slot(owner_id,date,reserved_start)"
    );
  }
  if (includePatientCare) await migratePatientCare();
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await migratePlatform();
    console.log("Migração da plataforma aplicada.");
  } finally {
    await db.end();
  }
}
