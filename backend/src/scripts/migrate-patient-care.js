import { pathToFileURL } from "node:url";
import { db } from "../config/db.js";
import { decodeClinicalKey, decrypt, encrypt } from "../modules/clinical-documents/clinical.domain.js";
import { transaction } from "../modules/clinical-documents/clinical.repository.js";

// Apply with V3 writes paused. DDL can be retried after a partial run.
export async function migratePatientCare() {
  const key = decodeClinicalKey(process.env.CLINICAL_ENCRYPTION_KEY);
  for (const [table, column, definition] of [
    ["patients", "primary_owner_id", "BIGINT UNSIGNED NULL"],
    ["patient_professionals", "care", "MEDIUMBLOB NULL"],
    ["patient_professionals", "archived", "BOOLEAN NOT NULL DEFAULT FALSE"]
  ]) {
    const [found] = await db.execute(
      "SELECT 1 FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name=? AND column_name=?",
      [table, column]
    );
    if (!found.length) await db.query(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }

  await transaction(async (conn) => {
    const [ambiguous] = await conn.query(
      `SELECT p.id FROM patients p LEFT JOIN patient_professionals pp ON pp.patient_id=p.id
       WHERE p.primary_owner_id IS NULL GROUP BY p.id HAVING COUNT(pp.owner_id)<>1 LIMIT 20`
    );
    if (ambiguous.length) {
      throw Error(
        "Confira os vínculos dos pacientes antes de atribuir o profissional principal: " +
          ambiguous.map((patient) => patient.id).join(", ")
      );
    }
    const [patients] = await conn.query(
      `SELECT p.id,p.details,p.archived,pp.owner_id FROM patients p
       JOIN patient_professionals pp ON pp.patient_id=p.id WHERE p.primary_owner_id IS NULL`
    );
    for (const { id, details, archived, owner_id: owner } of patients) {
      const context = "v3:patient:" + id;
      const {
        start = "",
        end = "",
        status = "active",
        ...identity
      } = JSON.parse(decrypt(key, details, context));
      await conn.execute(
        "UPDATE patient_professionals SET care=?,archived=? WHERE patient_id=? AND owner_id=?",
        [
          encrypt(key, JSON.stringify({ start, end, status }), "v3:care:" + id + ":" + owner),
          archived,
          id,
          owner
        ]
      );
      await conn.execute("UPDATE patients SET details=?,primary_owner_id=? WHERE id=?", [
        encrypt(key, JSON.stringify(identity), context),
        owner,
        id
      ]);
    }
    const [[invalid]] = await conn.query(
      `SELECT 1 FROM patients p LEFT JOIN patient_professionals pp
       ON pp.patient_id=p.id AND pp.owner_id=p.primary_owner_id
       WHERE pp.care IS NULL
       UNION ALL SELECT 1 FROM patient_professionals WHERE care IS NULL LIMIT 1`
    );
    if (invalid)
      throw Error("Há acompanhamentos sem dados migrados. Confira os vínculos antes de prosseguir.");
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await migratePatientCare();
    console.log("Migração de acompanhamentos aplicada.");
  } finally {
    await db.end();
  }
}
