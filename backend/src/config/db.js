import mysql from "mysql2/promise";
import { databaseConnectionOptions, env } from "./env.js";

export const db = mysql.createPool({
  ...databaseConnectionOptions,
  database: env.dbName,
  connectionLimit: 10,
  waitForConnections: true,
  queueLimit: 0
});

export async function pingDatabase() {
  await db.query("SELECT 1");
}
