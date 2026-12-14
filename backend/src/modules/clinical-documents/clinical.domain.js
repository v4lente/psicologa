import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { AppError } from "../../shared/errors/AppError.js";

export const fields = Object.freeze([
  ["identification", "Identificação"], ["demand", "Descrição da demanda"],
  ["procedure", "Procedimento"], ["analysis", "Análise"],
  ["conclusion", "Conclusão"], ["references", "Referências"]
]);
const narrative = z.string().trim().max(10000);
export const reportSchema = z.object({
  label: z.string().trim().min(2).max(100),
  city: z.string().trim().max(120),
  ...Object.fromEntries(fields.map(([id]) => [id, narrative]))
}).strict();
export const transitionFrom = Object.freeze({
  edit: "draft", finalize: "draft", sign: "ready", deliver: "signed"
});
export function requireTransition(row, action, revision) {
  if (row.status !== transitionFrom[action] || row.revision !== revision) {
    throw new AppError("A versão mudou ou não permite esta ação. Reabra o caso antes de tentar novamente.", 409);
  }
}
export function requireComplete(body) {
  if (!body.city || fields.some(([id]) => !body[id])) {
    throw new AppError("Preencha o local de emissão e as seis seções antes de finalizar.", 422);
  }
}
export function decodeClinicalKey(value) {
  if (!/^[A-Za-z0-9+/]{43}=$/.test(value || "")) throw new Error("CLINICAL_ENCRYPTION_KEY deve conter 32 bytes em Base64.");
  const key = Buffer.from(value, "base64");
  if (key.length !== 32 || key.toString("base64") !== value) throw new Error("CLINICAL_ENCRYPTION_KEY inválida.");
  return key;
}
export function encrypt(key, plain, context) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, nonce);
  cipher.setAAD(Buffer.from(context));
  const bytes = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([nonce, cipher.getAuthTag(), bytes]);
}
export function decrypt(key, envelope, context) {
  const decipher = createDecipheriv("aes-256-gcm", key, envelope.subarray(0, 12));
  decipher.setAAD(Buffer.from(context));
  decipher.setAuthTag(envelope.subarray(12, 28));
  return Buffer.concat([decipher.update(envelope.subarray(28)), decipher.final()]);
}
export const sha256 = (contents) => createHash("sha256").update(contents).digest();
export const uploadLimit = 3 * 1024 * 1024;
export function requirePdf(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length > uploadLimit || buffer.length < 64 ||
      !/^%PDF-[12]\.\d/.test(buffer.subarray(0, 9).toString("ascii")) ||
      !/%%EOF\s*$/.test(buffer.subarray(-1024).toString("latin1"))) {
    throw new AppError("Envie um arquivo PDF de até 3 MiB.", 422);
  }
}
