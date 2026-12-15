import { readFile } from "node:fs/promises";
import { runAutoMigrations } from "../src/bootstrap/autoMigrate.js";
import { ensureAdminUser } from "../src/modules/auth/auth.service.js";
import { migratePlatform } from "../src/scripts/migrate-platform.js";
import { rows, one, env, secret, digest } from "../src/modules/platform/common.js";
export async function fixture(options) {
  if (
    !/^v3_test_\w+$/.test(env.dbName) ||
    env.dbHost !== "127.0.0.1" ||
    !env.platform ||
    env.nodeEnv === "production" ||
    process.env.RUN_PLATFORM_INTEGRATION !== "1"
  )
    throw Error("Use banco local de teste V3.");
  await runAutoMigrations();
  await ensureAdminUser();
  const sql = await readFile(
    new URL("../database/migrations/20261214_clinical_documents.sql", import.meta.url),
    "utf8"
  );
  for (const q of sql
    .split(";")
    .map((v) => v.trim())
    .filter(Boolean))
    await rows(q);
  const { id } = await one("SELECT id FROM users WHERE email=?", [env.adminEmail]);
  await rows("INSERT IGNORE INTO clinical_profiles VALUES(?,'07/00000')", [id]);
  await migratePlatform(options);
  return id;
}
export async function cookie(id) {
  const key = secret();
  await rows("INSERT INTO platform_sessions VALUES(?,?,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 1 HOUR))", [
    digest(key),
    id
  ]);
  return "clinic=" + key;
}
