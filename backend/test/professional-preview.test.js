import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import test from "node:test";
import jwt from "jsonwebtoken";

test("only an authenticated administrator can load the preview, even with clinical cases disabled", async t => {
  const secret = randomBytes(32).toString("hex");
  Object.assign(process.env, {
    JWT_SECRET: secret, CLINICAL_DOCUMENTS_ENABLED: "false",
    DB_HOST: "127.0.0.1", DB_USER: "unused", DB_NAME: "preview_test"
  });
  const { app } = await import("../src/app.js");
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const url = `http://127.0.0.1:${server.address().port}/api/admin/professional-preview`;
  const get = token => fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  const sign = (role, expiresIn = 60) => jwt.sign({ sub: 1, role }, secret, { expiresIn });

  assert.equal((await get()).status, 401);
  assert.equal((await get(sign("admin", -10))).status, 401);
  assert.equal((await get(sign("other"))).status, 403);
  const response = await get(sign("admin"));
  assert.equal(response.status, 200);
  assert.match(response.headers.get("cache-control"), /no-store/);
  assert.match((await response.json()).sample.label, /Amostra fictícia/);
});
