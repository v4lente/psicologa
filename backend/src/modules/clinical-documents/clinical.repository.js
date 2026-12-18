import { env } from "../../config/env.js";
import { AppError } from "../../shared/errors/AppError.js";

export async function activeCase(conn, owner, id, lock = false) {
  const [[row]] = await conn.execute(
    `SELECT c.current_version AS version, v.revision, v.status, v.body, v.frozen_hash${env.platform ? ', c.patient_id' : ''}
     FROM clinical_cases c JOIN clinical_report_versions v ON v.case_id = c.id AND v.version = c.current_version
     WHERE c.owner_id = ? AND c.id = ?${lock ? " FOR UPDATE" : ""}`, [owner, id]
  );
  if (!row) throw new AppError("Caso não encontrado.", 404);
  return row;
}
export async function audit(conn, owner, id, version, action) {
  await conn.execute("INSERT INTO clinical_audit_events (owner_id, case_id, version, action) VALUES (?, ?, ?, ?)",
    [owner, id, version, action]);
}
export function touch(conn, id) {
  return conn.execute("UPDATE clinical_cases SET updated_at = CURRENT_TIMESTAMP(6) WHERE id = ?", [id]);
}
