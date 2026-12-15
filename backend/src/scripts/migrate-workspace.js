import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { db } from "../config/db.js";

export async function migrateWorkspace() {
  await db.query("SELECT care,archived FROM patient_professionals LIMIT 0");
  const sql = await readFile(new URL("../../database/migrations/20261216_clinical_workspace.sql", import.meta.url), "utf8");
  for (const statement of sql.split(";").map((part) => part.trim()).filter(Boolean)) {
    await db.query(statement);
  }
  for (const [column, type] of [["clinical_modality", "VARCHAR(12)"], ["return_for", "BIGINT UNSIGNED"]]) {
    const [found] = await db.execute(
      "SELECT 1 FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='appointments' AND column_name=?",
      [column]
    );
    if (!found.length) await db.query("ALTER TABLE appointments ADD COLUMN " + column + " " + type + " NULL");
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await migrateWorkspace();
    console.log("Migração da área de trabalho aplicada.");
  } finally {
    await db.end();
  }
}
