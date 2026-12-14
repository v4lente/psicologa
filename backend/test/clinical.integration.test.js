import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("clinical HTTP lifecycle with a disposable MariaDB/MySQL database", { skip: process.env.RUN_CLINICAL_INTEGRATION !== "1" }, async (t) => {
  assert.equal(process.env.DB_HOST, "127.0.0.1");
  assert.match(process.env.DB_NAME || "", /^v2_test_[a-z0-9_]+$/);
  process.env.CLINICAL_DOCUMENTS_ENABLED = "true";
  process.env.CLINICAL_ENCRYPTION_KEY = randomBytes(32).toString("base64");
  const [{ app }, { db }, { runAutoMigrations }, { default: bcrypt }] = await Promise.all([
    import("../src/app.js"), import("../src/config/db.js"), import("../src/bootstrap/autoMigrate.js"), import("bcryptjs")
  ]);
  const password = randomBytes(18).toString("base64url");
  const id = randomUUID().slice(0, 8);
  await runAutoMigrations();
  const sql = await readFile(new URL("../database/migrations/20261214_clinical_documents.sql", import.meta.url), "utf8");
  for (const statement of sql.split(";").map((s) => s.trim()).filter(Boolean)) await db.query(statement);
  const auth = await Promise.all(["author", "other", "no-profile"].map(async (person) => {
    const email = `${person}-${id}@example.test`;
    const [result] = await db.execute("INSERT INTO users (name,email,password_hash,role) VALUES (?,?,?,'admin')",
      ["Usuário fictício", email, await bcrypt.hash(password, 6)]);
    if (person !== "no-profile") await db.execute("INSERT INTO clinical_profiles (owner_id,crp) VALUES (?,?)", [result.insertId, "00/00000"]);
    return { email, password };
  }));
  const server = await new Promise((resolve) => { const instance = app.listen(0, "127.0.0.1", () => resolve(instance)); });
  t.after(async () => { await new Promise((resolve) => server.close(resolve)); await db.end(); });
  const origin = `http://127.0.0.1:${server.address().port}/api`;
  async function call(path, { method = "GET", token, json, pdf, headers = {} } = {}) {
    return fetch(origin + path, { method, headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(json ? { "Content-Type": "application/json" } : {}),
      ...(pdf ? { "Content-Type": "application/pdf" } : {}), ...headers
    }, body: json ? JSON.stringify(json) : pdf });
  }
  const sessions = await Promise.all(auth.map(async (json) => (await (await call("/auth/login", { method: "POST", json })).json()).token));
  assert.ok(sessions.every(Boolean));
  assert.equal((await call("/professional/cases")).status, 401);
  assert.equal((await call("/professional/cases", { token: sessions[2] })).status, 403);
  const token = sessions[0];
  const report = { label: `Fictício ${id}`, city: "Cidade fictícia", identification: "Exemplo", demand: "Exemplo",
    procedure: "Exemplo", analysis: "Exemplo", conclusion: "Exemplo", references: "Exemplo" };
  const created = await call("/professional/cases", { method: "POST", token, json: report });
  assert.equal(created.status, 201);
  assert.equal(created.headers.get("cache-control"), "no-store, private");
  const { id: caseId } = await created.json();
  const path = `/professional/cases/${caseId}`;
  assert.equal((await call(path, { token: sessions[1] })).status, 404);
  const [[stored]] = await db.execute("SELECT body FROM clinical_report_versions WHERE case_id = ?", [caseId]);
  assert.equal(stored.body.includes(Buffer.from(report.label)), false);
  const version = 1;
  const edits = await Promise.all([1, 2].map(() => call(path, { method: "PUT", token, json: { version, revision: 1, report } })));
  assert.deepEqual(edits.map((response) => response.status).sort(), [200, 409]);
  assert.equal((await call(path + "/finalize", { method: "POST", token, json: { version, revision: 2 } })).status, 204);
  const original = await call(path + "/1/pdf/original", { token });
  assert.match(original.headers.get("content-disposition"), /attachment/);
  const pdf = Buffer.from(await original.arrayBuffer());
  assert.match(pdf.toString("ascii",0,5), /%PDF-/);
  // The fixtures below represent different bytes, NOT valid digital signatures.
  const fixture = (label) => Buffer.concat([pdf.subarray(0,-7), Buffer.from(`\n% QA fixture ${label}\n%%EOF\n`)]);
  const att = (kind, bytes, revision, reviewed = true) => call(path + "/1/attach/" + kind, {
    method: "POST", token, pdf: bytes, headers: { "X-Report-Revision": String(revision), "X-Manual-Review": reviewed ? "confirmed" : "no" }
  });
  assert.equal((await att("assinado", fixture("test"), 3, false)).status, 422);
  assert.equal((await att("assinado", pdf, 3)).status, 422);
  assert.equal((await att("assinado", fixture("test"), 3)).status, 204);
  assert.equal((await att("recibo", fixture("other"), 4)).status, 204);
  assert.equal((await call(path, { token }).then((r) => r.json())).status, "delivered");
  assert.equal((await call(path + "/revise", { method:"POST", token, json:{ version, revision:5 } })).status, 201);
  const dto = await call(path, { token }).then((r) => r.json());
  assert.deepEqual(dto.versions.map((row) => row.status), ["draft", "delivered"]);
  assert.equal((await call(path, { method:"PUT", token, json:{ version:1, revision:1, report } })).status, 409);
  assert.equal((await call(path + "/1/pdf/assinado", { token: sessions[1] })).status, 404);
  assert.deepEqual(Buffer.from(await (await call(path + "/1/pdf/assinado", { token })).arrayBuffer()), fixture("test"));
});
