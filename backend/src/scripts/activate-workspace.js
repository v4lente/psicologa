import { pathToFileURL } from "node:url";
import { db } from "../config/db.js";
import { env } from "../config/env.js";
import { decodeClinicalKey } from "../modules/clinical-documents/clinical.domain.js";
import { migrateClinicalDocuments } from "./migrate-clinical-documents.js";
import { migratePlatform } from "./migrate-platform.js";
import { migrateWorkspace } from "./migrate-workspace.js";

const initialTables = ["appointments", "availabilities", "contents", "google_integrations", "users"];

// Exclusivo para a primeira ativação em uma agenda com uma única conta.
// As alterações DDL do MySQL não podem ser desfeitas com ROLLBACK.
export async function activateWorkspace() {
  if (!env.workspace)
    throw Error("Defina PLATFORM_V3=true e CLINICAL_WORKSPACE_ENABLED=true na implantação de ativação.");
  decodeClinicalKey(process.env.CLINICAL_ENCRYPTION_KEY);
  if (!process.env.ADMIN_EMAIL?.trim()) throw Error("Informe ADMIN_EMAIL da conta existente.");
  const crp = process.env.CLINICAL_OWNER_CRP?.trim();
  if (!/^\d{2}\/\d{3,10}$/.test(crp || ""))
    throw Error("Informe o CRP verificado em CLINICAL_OWNER_CRP no formato região/número.");

  const [tables] = await db.query(
    "SELECT TABLE_NAME AS name FROM information_schema.tables WHERE TABLE_SCHEMA=DATABASE()"
  );
  if (tables.length !== initialTables.length || !tables.every(({ name }) => initialTables.includes(name)))
    throw Error("A ativação exige apenas as cinco tabelas iniciais. Confira o banco antes de continuar.");
  const [users] = await db.execute(
    "SELECT id, role='admin' AND email=? AS isOwner FROM users LIMIT 2", [env.adminEmail]
  );
  if (users.length !== 1 || !users[0].isOwner)
    throw Error("ADMIN_EMAIL deve identificar a única conta administradora da agenda.");

  await migrateClinicalDocuments();
  await db.execute("INSERT INTO clinical_profiles(owner_id,crp) VALUES(?,?)", [users[0].id, crp]);
  await migratePlatform();
  await migrateWorkspace();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const optional = process.argv.includes("--if-requested");
  try {
    if (!optional || process.env.CLINICAL_WORKSPACE_ACTIVATE_ON_BUILD === "true") {
      await activateWorkspace();
      console.log("Área clínica ativada. Remova as variáveis temporárias de ativação.");
    }
  } catch (error) {
    // Não inclua consultas, credenciais ou valores do banco nos logs de implantação.
    console.error("Falha na ativação da área clínica.", error.code || error.message);
    process.exitCode = 1;
  } finally {
    await db.end();
  }
}
