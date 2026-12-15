import { spawn } from "node:child_process";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { open, appendFile } from "node:fs/promises";
import { createWriteStream } from "node:fs";
import { Writable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { once } from "node:events";
import { env } from "../config/env.js";
import { decodeClinicalKey } from "../modules/clinical-documents/clinical.domain.js";

const [mode, file, output] = process.argv.slice(2);
const key = decodeClinicalKey(process.env.BACKUP_ENCRYPTION_KEY);
if (!file || process.env.BACKUP_ENCRYPTION_KEY === process.env.CLINICAL_ENCRYPTION_KEY)
  throw Error("Informe o arquivo e uma chave de backup independente.");
const header = Buffer.from("CLINIC01");
async function backup() {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, nonce);
  cipher.setAAD(header);
  if (!/^[a-zA-Z0-9_]+$/.test(env.dbName)) throw Error("Nome de banco inválido.");
  const child = spawn(
    process.env.DB_DUMP_BIN || "mariadb-dump",
    [
      "--no-defaults",
      ...(env.dbHost === "127.0.0.1" && process.env.LOCAL_DUMP_NO_TLS === "true" ? ["--skip-ssl"] : []),
      "--protocol=tcp",
      "--host=" + env.dbHost,
      "--port=" + env.dbPort,
      "--user=" + env.dbUser,
      "--single-transaction",
      "--quick",
      "--hex-blob",
      "--max-allowed-packet=64M",
      env.dbName
    ],
    {
      windowsHide: true,
      stdio: ["ignore", "pipe", "inherit"],
      env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, MYSQL_PWD: env.dbPassword }
    }
  );
  const closed = once(child, "close");
  const out = createWriteStream(file, { flags: "wx", mode: 0o600 });
  out.write(Buffer.concat([header, nonce]));
  try {
    const [[code]] = await Promise.all([closed, pipeline(child.stdout, cipher, out)]);
    if (code !== 0) throw Error("Dump incompleto.");
    await appendFile(file, cipher.getAuthTag());
  } catch (e) {
    child.kill();
    throw e;
  }
}
async function readBackup(destination) {
  const handle = await open(file, "r");
  try {
    const { size } = await handle.stat();
    const first = Buffer.alloc(20),
      tag = Buffer.alloc(16);
    if (size <= 36) throw Error("Arquivo incompleto.");
    await handle.read(first, 0, 20, 0);
    await handle.read(tag, 0, 16, size - 16);
    if (!first.subarray(0, 8).equals(header)) throw Error("Formato inválido.");
    const decipher = createDecipheriv("aes-256-gcm", key, first.subarray(8));
    decipher.setAAD(header);
    decipher.setAuthTag(tag);
    await pipeline(
      handle.createReadStream({ start: 20, end: size - 17, autoClose: false }),
      decipher,
      destination
    );
  } finally {
    await handle.close();
  }
}
if (mode === "create") await backup();
else if (["verify", "extract"].includes(mode)) {
  await readBackup(
    new Writable({
      write(chunk, encoding, done) {
        done();
      }
    })
  );
  if (mode === "extract") {
    if (!output) throw Error("Indique um novo arquivo SQL em local protegido.");
    await readBackup(createWriteStream(output, { flags: "wx", mode: 0o600 }));
  }
} else throw Error("Use create, verify ou extract.");
console.log("Operação concluída.");
