import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import { decodeClinicalKey, decrypt, encrypt, reportSchema, requireComplete, requirePdf, requireTransition, sha256 } from "../src/modules/clinical-documents/clinical.domain.js";
import { makeReportPdf } from "../src/modules/clinical-documents/clinical.pdf.js";
import { createAppointmentSchema } from "../src/modules/appointments/appointments.schema.js";
import { contentSchema } from "../src/modules/content/content.schema.js";

const key = randomBytes(32);
const report = {
  label: "Caso fictício", city: "Cidade de exemplo", identification: "Pessoa fictícia",
  demand: "Demonstração", procedure: "Entrevista ilustrativa", analysis: "Análise fictícia",
  conclusion: "Conclusão fictícia", references: "Referência de exemplo"
};
test("clinical data is authenticated, scoped to the case and never deterministic", () => {
  assert.deepEqual(decodeClinicalKey(key.toString("base64")), key);
  assert.throws(() => decodeClinicalKey("not-a-key"));
  const body = JSON.stringify(report);
  const a = encrypt(key, body, "case:1:body");
  const b = encrypt(key, body, "case:1:body");
  assert.notDeepEqual(a, b);
  assert.equal(decrypt(key, a, "case:1:body").toString(), body);
  assert.throws(() => decrypt(key, a, "case:2:body"));
  a[30] ^= 1;
  assert.throws(() => decrypt(key, a, "case:1:body"));
});
test("only the expected state and revision allow each transition", () => {
  for (const [action, status] of [["edit","draft"], ["finalize","draft"], ["sign","ready"], ["deliver","signed"]]) {
    assert.doesNotThrow(() => requireTransition({ status, revision: 2 }, action, 2));
    assert.throws(() => requireTransition({ status: "delivered", revision: 2 }, action, 2), { statusCode: 409 });
    assert.throws(() => requireTransition({ status, revision: 3 }, action, 2), { statusCode: 409 });
  }
});
test("the six sections and date locality are required before freezing the report", () => {
  assert.doesNotThrow(() => requireComplete(reportSchema.parse(report)));
  assert.throws(() => requireComplete({ ...report, conclusion: "" }), { statusCode: 422 });
  assert.throws(() => requireComplete({ ...report, city: "" }), { statusCode: 422 });
});
test("generates a PDF, paginates long reports and rejects non-PDF uploads", async () => {
  const pdf = await makeReportPdf({ ...report, analysis: "Texto fictício de análise. ".repeat(380) },
    { author: "Profissional de teste", crp: "00/00000", version: 1, caseId: "case-test" });
  assert.doesNotThrow(() => requirePdf(pdf));
  assert.equal(sha256(pdf).length, 32);
  assert.ok((pdf.toString("latin1").match(/\/Type \/Page\b/g) || []).length > 1);
  assert.throws(() => requirePdf(Buffer.from("<html>upload.html</html>")), { statusCode: 422 });
});
test("public appointment schema strips any submitted notes", () => {
  const safe = createAppointmentSchema.parse({
    patientName: "Cliente Exemplo", email: "example@example.test", phone: "51999990000",
    date: "2027-01-02", startTime: "10:00", notes: "não persistir",
    operationId: "11111111-1111-1111-1111-111111111111"
  });
  assert.equal(Object.hasOwn(safe, "notes"), false);
  assert.equal(safe.operationId, "11111111-1111-1111-1111-111111111111");
});

test("content validation accepts the compact timezone offset used before Zod 4", () => {
  const content = contentSchema.parse({
    title: "Título fictício", excerpt: "Resumo de exemplo", body: "Texto fictício com mais de trinta caracteres.",
    publishedAt: "2026-12-19T12:30:00-0300"
  });
  assert.equal(content.publishedAt, "2026-12-19T12:30:00-03:00");
});
