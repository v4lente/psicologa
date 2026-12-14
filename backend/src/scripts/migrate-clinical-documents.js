import { readFile } from "node:fs/promises";
import { db } from "../config/db.js";
try {
  const sql = await readFile(new URL("../../database/migrations/20261214_clinical_documents.sql", import.meta.url), "utf8");
  for (const statement of sql.split(";").map((value) => value.trim()).filter(Boolean)) await db.query(statement);
  console.log("Migração clínica aplicada.");
} finally {
  await db.end();
}
