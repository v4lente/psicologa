import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { setTimeout } from "node:timers/promises";
import test from "node:test";

test("publicação, HTTP, agenda V2 e migração V2 → V3 → V4", {
  skip: process.env.RUN_PUBLIC_INTEGRATION !== "1"
}, async (t) => {
  assert.equal(process.env.DB_HOST, "127.0.0.1");
  assert.match(process.env.DB_NAME || "", /^v2_test_public_\w+$/);
  assert.equal(process.env.NODE_ENV, "test");
  const { app } = await import("../src/app.js");
  const { db } = await import("../src/config/db.js");
  const { env } = await import("../src/config/env.js");
  const { ensureAdminUser } = await import("../src/modules/auth/auth.service.js");
  const { ensureBookingSchema } = await import("../src/bootstrap/bookingSchema.js");
  const { runAutoMigrations } = await import("../src/bootstrap/autoMigrate.js");
  const { migrateClinicalDocuments } = await import("../src/scripts/migrate-clinical-documents.js");
  const { migratePlatform } = await import("../src/scripts/migrate-platform.js");
  const { migrateWorkspace } = await import("../src/scripts/migrate-workspace.js");
  const { createAppointment } = await import("../src/modules/appointments/appointments.service.js");
  assert.ok(!env.platform && !env.whatsappEnabled && !env.googleClientId);
  t.after(() => db.end());
  await runAutoMigrations({ explicit: true });
  await ensureBookingSchema(db, { platform: false, verifyOnly: true });
  await db.query("ALTER TABLE appointments DROP INDEX uk_appointments_slot, ADD UNIQUE KEY uk_appointments_slot(date,start_time)");
  await assert.rejects(ensureBookingSchema(db, { platform: false, verifyOnly: true }));
  await runAutoMigrations({ explicit: true });
  await runAutoMigrations({ explicit: true });
  await ensureAdminUser();
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const base = "http://127.0.0.1:" + server.address().port;
  let token;
  async function http(path, { method = "GET", body, admin, status = 200 } = {}) {
    const response = await fetch(base + path, {
      method, headers: { ...(admin ? { Authorization: "Bearer " + token } : {}), "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    if (status) assert.equal(response.status, status, method + " " + path);
    return response;
  }
  const post = (path, body, status) => http("/api" + path, { method: "POST", body, admin: path.startsWith("/admin/"), status });
  token = (await (await post("/auth/login", { email: env.adminEmail, password: env.adminPassword }, 200)).json()).token;

  const article = { title: "Título fictício", excerpt: "Resumo fictício para publicação.", body: "Texto fictício com mais de trinta caracteres.", isFeatured: true };
  const contents = "/api/public/contents";
  const detail = contents + "/titulo-ficticio";
  const url = "/conteudos/titulo-ficticio";
  const index = await http("/");
  assert.match(await index.text(), /rel="canonical" href="https:\/\/www\.thaiscoletto\.com\.br\/"/);
  const sitemap = async () => (await http("/sitemap.xml")).text();
  const { id } = await (await post("/admin/contents", article, 201)).json();
  const listing = async () => (await http(contents)).json();
  const update = (body, status = 204) => http("/api/admin/contents/" + id, {
    method: "PUT", body, status, admin: true
  });
  const { isFeatured, ...text } = article;
  const readAdmin = async () => (await (await http("/api/admin/contents", { admin: true })).json()).find((item) => item.id === id);
  assert.equal((await readAdmin()).publishedAt, null);
  assert.equal((await readAdmin()).isFeatured, true);
  await update({ ...text, title: "Título alterado" });
  assert.equal((await readAdmin()).slug, "titulo-ficticio");
  assert.equal((await readAdmin()).isFeatured, true);
  await update({ ...text, publishedAt: "2026-02-30T08:00:00Z" }, 422);
  await http(detail, { status: 404 });
  await http(url, { status: 404 });
  assert.doesNotMatch(await sitemap(), /admin\/login|titulo-ficticio/);

  const future = new Date(Date.now() + 2600);
  const scheduled = new Date(future.getTime() - 3 * 3600000).toISOString().slice(0, 19) + "-03:00";
  await update({ ...text, publishedAt: scheduled });
  assert.equal((await readAdmin()).publishedAt, future.toISOString().slice(0, 19) + "Z");
  assert.equal((await listing()).some((item) => item.id === id), false);
  await http(detail, { status: 404 });
  assert.doesNotMatch(await sitemap(), /titulo-ficticio/);
  await setTimeout(Math.max(0, future.getTime() - Date.now()));
  const summary = (await listing()).find((item) => item.id === id);
  assert.equal(summary.isFeatured, true);
  assert.equal("body" in summary, false);
  assert.equal((await (await http(detail)).json()).body, article.body);
  assert.match(await (await http(url)).text(), /<title>Título fictício \| Thais Coletto<\/title>/);
  assert.match(await sitemap(), /conteudos\/titulo-ficticio/);
  await update({ ...text, publishedAt: null });
  await http(detail, { status: 404 });
  assert.doesNotMatch(await sitemap(), /titulo-ficticio/);
  await update({ ...text, publishNow: true });
  await http(detail);
  await update({ ...text, publishedAt: null });
  await http(detail, { status: 404 });

  for (const route of ["/admin/login", "/conta/ativar#token=ficticio", "/profissional/area/agenda?data=2035-01-02&vista=day",
    "/profissional/laudos?case=" + randomUUID(), "/profissional/v4/agenda", "/paciente/consultas"]) {
    assert.match((await http(route)).headers.get("x-robots-tag"), /noindex/);
  }
  await http("/caminho-invalido", { status: 404 });
  assert.match((await http("/assets/ausente.js", { status: 404 })).headers.get("content-type"), /text\/plain/);
  assert.match((await http("/api/ausente", { status: 404 })).headers.get("content-type"), /application\/json/);

  const date = "2035-01-02";
  await db.query(`INSERT INTO availabilities(weekday,start_time,end_time,slot_minutes) VALUES
    (2,'09:00','12:00',60),(2,'09:30','12:30',60)`);
  const calendar = await (await http("/api/public/booking-calendar?month=2035-01")).json();
  assert.equal(calendar.timeZone, "America/Sao_Paulo");
  assert.ok(calendar.availableDays.includes(date));
  const booking = { date, startTime: "09:00", patientName: "Pessoa fictícia", email: "ficticia@example.test", phone: "51999999999", operationId: randomUUID() };
  const invalid = await post("/public/appointments", { ...booking, patientName: "a".repeat(121) }, 422);
  assert.match((await invalid.json()).details[0].message, /120/);
  const first = await post("/public/appointments", booking, 201);
  const saved = await first.json();
  assert.equal(saved.status, "scheduled");
  assert.equal((await (await post("/public/appointments", booking, 201)).json()).id, saved.id);
  assert.equal((await db.query("SELECT COUNT(*) AS total FROM appointments"))[0][0].total, 1);
  await post("/public/appointments", { ...booking, startTime: "09:30", operationId: randomUUID() }, 409);
  await http("/api/admin/appointments/" + saved.id + "/status", { method: "PATCH", body: { status: "cancelled" }, admin: true, status: 204 });
  const results = await Promise.all([1, 2].map(() => post("/public/appointments", { ...booking, operationId: randomUUID() }, null)));
  assert.deepEqual(results.map(({ status }) => status).sort(), [201, 409]);
  assert.equal((await db.query("SELECT COUNT(*) AS total FROM appointments"))[0][0].total, 2);

  let calendarCalls = 0;
  let whatsappCalls = 0;
  const providers = {
    async calendar() { calendarCalls += 1; throw Error("Google indisponível no teste"); },
    async whatsapp() { whatsappCalls += 1; throw Error("Notificação indisponível no teste"); }
  };
  const attempt = { ...booking, startTime: "10:30", operationId: randomUUID() };
  const registered = await createAppointment(attempt, undefined, providers);
  const recovered = await createAppointment(attempt, undefined, providers);
  assert.equal(recovered.id, registered.id);
  assert.equal(recovered.googleCalendarStatus, "failed");
  assert.equal(recovered.whatsappStatus, "failed");
  assert.equal(calendarCalls, 1);
  assert.equal(whatsappCalls, 1);

  await migrateClinicalDocuments();
  await db.execute("INSERT INTO clinical_profiles(owner_id,crp) SELECT id,'07/00000' FROM users WHERE email=?", [env.adminEmail]);
  await migratePlatform();
  await db.query("ALTER TABLE appointments DROP INDEX uk_appointments_slot, ADD UNIQUE KEY uk_appointments_slot(date,owner_id,reserved_start)");
  await migratePlatform();
  await ensureBookingSchema(db, { platform: true, verifyOnly: true });
  await migrateWorkspace();
  await migrateWorkspace();
  await ensureBookingSchema(db, { platform: true, verifyOnly: true });
  assert.equal((await db.query("SELECT COUNT(*) AS total FROM appointments"))[0][0].total, 3);
});
