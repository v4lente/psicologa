import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { db } from "../config/db.js";

export async function migrateClinicalDocuments() {
  const sql = await readFile(new URL("../../database/migrations/20261214_clinical_documents.sql", import.meta.url), "utf8");
  for (const statement of sql.split(";").map((value) => value.trim()).filter(Boolean)) await db.query(statement);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await migrateClinicalDocuments();
    console.log("Migração clínica aplicada.");
  } finally {
    await db.end();
  }
}
