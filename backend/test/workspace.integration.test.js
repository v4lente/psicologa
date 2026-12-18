import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import test from "node:test";

test("V4 — prontuário persistente, revisões, agenda, documentos e isolamento", {
  skip: process.env.RUN_WORKSPACE_INTEGRATION !== "1"
}, async (t) => {
  assert.equal(process.env.DB_HOST, "127.0.0.1");
  assert.match(process.env.DB_NAME || "", /^v3_test_workspace_\w+$/);
  const { fixture, cookie } = await import("../test-support/platform-fixture.js");
  const { migrateWorkspace } = await import("../src/scripts/migrate-workspace.js");
  const { db, rows, one, env, localDay, seal } = await import("../src/modules/platform/common.js");
  assert.ok(env.workspace && env.portal && !env.whatsappEnabled && !env.googleClientId);
  t.after(() => db.end());
  const ownerId = await fixture();
  await migrateWorkspace();
  await migrateWorkspace();
  const { app } = await import("../src/app.js");
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const base = "http://127.0.0.1:" + server.address().port + "/api";
  const ws = "/professional/workspace";
  const owner = await cookie(ownerId);
  async function actor(role) {
    const { insertId: id } = await rows("INSERT INTO users(name,email,password_hash,role) VALUES(?,?,'invalid',?)",
      ["Conta fictícia", randomUUID() + "@example.test", role]);
    await rows("INSERT INTO user_roles VALUES(?,?)", [id, role]);
    await rows("INSERT INTO platform_accounts(user_id) VALUES(?)", [id]);
    if (role === "professional") await rows("INSERT INTO clinical_profiles VALUES(?,'00/12345')", [id]);
    return { id, session: await cookie(id) };
  }
  async function call(session, path, body, method = body ? "POST" : "GET") {
    return fetch(base + path, {
      method,
      headers: { cookie: session || "", "Content-Type": "application/json", "X-Clinic-Request": "1" },
      body: body ? JSON.stringify(body) : undefined
    });
  }
  async function request(session, path, body, status = 200, method) {
    const response = await call(session, path, body, method);
    const pdf = response.headers.get("content-type")?.startsWith("application/pdf");
    const result = pdf ? Buffer.from(await response.arrayBuffer()) : await response.text();
    assert.equal(response.status, status, (method || (body ? "POST" : "GET")) + " " + path + " " + String(result).slice(0, 300));
    assert.match(response.headers.get("cache-control") || "", /no-store/);
    return pdf || !result ? result : JSON.parse(result);
  }
  const other = await actor("professional");
  const administrative = await actor("admin");
  const portal = await actor("patient");
  await request(null, ws, null, 401);
  await request(administrative.session, ws, null, 403);
  await request(portal.session, ws, null, 403);
  const { id: patient } = await request(owner, "/professional/patients", {
    name: "Paciente fictício", birth: "1987-06-04", phone: "", email: "paciente@example.test"
  }, 201);
  await rows("INSERT INTO patient_portal_accounts VALUES(?,?)", [patient, portal.id]);
  await request(owner, "/professional/patients/" + patient + "/professionals", { professionalId: other.id, confirmed: true }, 201);
  const today = localDay();
  async function booking(time, end, status, linked, day = today) {
    const { insertId } = await rows(`INSERT INTO appointments(patient_name,email,phone,date,start_time,end_time,status,owner_id,patient_id)
      VALUES('Paciente fictício','paciente@example.test','',?,?,?,?,?,?)`, [day, time, end, status, ownerId, linked]);
    return String(insertId);
  }
  const previous = await booking("08:00", "08:50", "completed", patient, "2022-04-06");
  const visit = await booking("09:00", "09:50", "scheduled", null);
  const second = await booking("10:00", "10:50", "confirmed", patient);
  const unlinked = await booking("11:00", "11:50", "confirmed", null);
  const state = (id) => ws + "/appointments/" + id + "/state";
  const notes = ws + "/appointments/" + visit + "/notes";
  const record = ws + "?appointment=" + visit;
  await request(other.session, record, null, 404);
  await request(owner, state(visit), { status: "inSession", patientId: patient, confirmed: true }, 409);
  await request(owner, state(visit), { status: "confirmed" }, 204);
  await request(owner, state(visit), { status: "waiting", patientId: patient }, 422);
  await request(owner, state(visit), { status: "waiting", patientId: patient, confirmed: true }, 204);
  await request(owner, state(visit), { status: "inSession", patientId: patient, confirmed: true }, 204);
  await request(owner, state(second), { status: "inSession", patientId: patient, confirmed: true }, 409);
  await request(owner, state(unlinked), { status: "noShow" }, 204);
  await request(owner, "/professional/patients/" + patient + "/access", { action: "archive", confirmed: true }, 409);
  await request(owner, "/admin/appointments/" + visit + "/status", { status: "cancelled" }, 409, "PATCH");
  assert.equal((await request(owner, ws)).appointments.find((item) => item.id === unlinked).status, "noShow");
  const doc = (text) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] });
  const privateText = "Anotação clínica fictícia reservada";
  await request(other.session, notes, { body: doc(privateText), revision: 0 }, 404, "PUT");
  assert.equal((await request(owner, notes, { body: doc(privateText), revision: 0 }, 200, "PUT")).revision, 1);
  const writes = await Promise.all([
    call(owner, notes, { body: doc(privateText + " 1"), revision: 1 }, "PUT"),
    call(owner, notes, { body: doc(privateText + " 2"), revision: 1 }, "PUT")
  ]);
  assert.deepEqual(writes.map((item) => item.status).sort(), [200, 409]);
  await Promise.all(writes.map((response) => response.text()));
  const reopened = await request(await cookie(ownerId), record);
  assert.equal(reopened.noteRevisions[visit], 2);
  assert.match(JSON.stringify(reopened.notes), new RegExp(privateText));
  assert.equal(reopened.appointments.find((item) => item.id === visit).patientId, patient);
  assert.ok(Math.abs(reopened.appointments.find((item) => item.id === visit).startedAt - Date.now()) < 60_000);
  const dayPath = ws + "/day";
  const started = performance.now();
  const initialDay = await request(owner, dayPath);
  const initialMs = Math.round(performance.now() - started);
  assert.ok(initialDay.appointments.some((item) => item.id === previous), "Uma pendência antiga continua visível");
  assert.ok(initialDay.appointments.some((item) => item.id === visit && item.status === "inSession"));
  assert.ok(initialDay.patients.every((item) => Object.keys(item).every((key) => ["id", "name", "social", "archived"].includes(key))));
  assert.ok(initialDay.appointments.every((item) => !("email" in item)));
  const sample = Array.from({ length: 120 }, (_, index) => {
    const date = new Date(Date.UTC(2020, 0, index + 1)).toISOString().slice(0, 10);
    return ["Histórico fictício", "historico@example.test", "", date, "08:00", "08:50", "completed", ownerId, patient];
  });
  await db.query("INSERT INTO appointments(patient_name,email,phone,date,start_time,end_time,status,owner_id,patient_id) VALUES ?", [sample]);
  const historicalVisits = await rows("SELECT id,DATE_FORMAT(date,'%Y-%m-%d') AS date FROM appointments WHERE owner_id=? AND patient_id=? AND date<'2021-01-01'", [ownerId, patient]);
  const historicalValues = historicalVisits.flatMap(({ id: appointment, date }) => {
    const id = randomUUID();
    const body = seal({ template: "Histórico", fields: [], author: "Profissional fictícia" }, `v4:progress:${ownerId}:${id}`);
    const instant = date + " 12:00:00";
    return [id, ownerId, patient, appointment, date, body, 1, instant, instant];
  });
  const placeholders = historicalVisits.map(() => "(?,?,?,?,?,?,?,?,?)").join(",");
  await rows(`INSERT INTO clinical_progress(id,owner_id,patient_id,appointment_id,effective_date,body,revision,created_at,finalized_at)
    VALUES ${placeholders}`, historicalValues);
  const expandedStart = performance.now();
  const expandedDay = await request(owner, dayPath);
  const expandedMs = Math.round(performance.now() - expandedStart);
  assert.deepEqual(expandedDay, initialDay);
  t.diagnostic(`Meu dia: ${Buffer.byteLength(JSON.stringify(initialDay))} bytes, ${initialMs}/${expandedMs} ms, antes/depois de 120 visitas concluídas.`);
  const agenda = await request(owner, ws + "/agenda?from=" + today + "&to=" + today);
  assert.ok(agenda.appointments.every(({ date }) => date === today));
  await request(administrative.session, dayPath, null, 403);
  await request(portal.session, dayPath, null, 403);
  assert.deepEqual((await request(other.session, dayPath)).appointments, []);
  const pageOfPatients = await request(owner, ws + "/patients?q=Paciente&limit=1");
  assert.equal(pageOfPatients.items[0].id, patient);
  assert.deepEqual((await request(owner, ws)).notes, {});
  assert.deepEqual((await request(other.session, ws + "?patient=" + patient)).notes, {});
  const noteRow = await one("SELECT body FROM session_notes WHERE appointment_id=?", [visit]);
  assert.ok(!noteRow.body.includes(Buffer.from(privateText)));
  await request(owner, notes, { revision: 2, body: { type: "doc", content: [{ type: "image", attrs: { src: "https://example.test" } }] } }, 422, "PUT");

  const progress = { patientId: patient, appointmentId: visit, templateId: "free", template: "Texto livre",
    fields: [{ label: "Registro", text: "" }], rich: doc("Evolução fictícia"), revision: 0, finalized: false };
  const id = randomUUID();
  const progressUrl = ws + "/progress/" + id;
  await request(owner, progressUrl, progress, 200, "PUT");
  await request(owner, progressUrl, { ...progress, finalized: true }, 409, "PUT");
  await request(owner, progressUrl, { ...progress, revision: 1, finalized: true }, 200, "PUT");
  await request(owner, progressUrl, { ...progress, revision: 2, finalized: false }, 409, "PUT");
  await request(other.session, progressUrl + "/addenda", { id: randomUUID(), text: "Adendo inválido" }, 404);
  const addendum = { id: randomUUID(), text: "Adendo fictício" };
  await request(owner, progressUrl + "/addenda", addendum, 204);
  await request(owner, progressUrl + "/addenda", addendum, 204);
  const final = (await request(owner, record)).progress.find((item) => item.id === id);
  assert.equal(final.addenda.length, 1);
  assert.equal(final.rich.content[0].content[0].text, "Evolução fictícia");
  assert.ok(final.finalized);
  assert.deepEqual((await request(other.session, ws + "?patient=" + patient)).progress, []);
  await request(owner, state(visit), { status: "completed" }, 204);
  await request(owner, notes, { body: doc(privateText), revision: 2 }, 409, "PUT");
  const bare = (await request(owner, ws)).progress.find((item) => item.id === id);
  assert.equal(bare.rich, undefined);

  const retro = randomUUID();
  await request(owner, ws + "/progress/" + retro, {
    ...progress, appointmentId: undefined, date: "2019-03-01", context: "Registro inicial", finalized: true
  }, 200, "PUT");
  await request(owner, ws + "/plans", { id: randomUUID(), patientId: patient, date: "2019-03-01", goals: "Meta fictícia", next: "Acompanhar" }, 204);
  await request(owner, ws + "/milestones", { id: randomUUID(), patientId: patient, date: today, type: "contact", title: "Contato fictício", text: "Seguimento" }, 204);
  await request(owner, ws + "/templates", { id: randomUUID(), name: "Modelo particular", fields: ["Campo"], instructions: doc("Instruções") }, 204);
  assert.equal((await request(other.session, ws)).templates.length, 0);
  const attach = randomUUID();
  const pdf = Buffer.from("%PDF-1.4\n" + "Documento fictício\n".repeat(5) + "%%EOF");
  await request(owner, ws + "/attachments", { id: attach, patientId: patient, appointmentId: visit,
    title: "Documento fictício", file: "data:application/pdf;base64," + pdf.toString("base64") }, 204);
  assert.deepEqual(await request(owner, ws + "/attachments/" + attach), pdf);
  await request(other.session, ws + "/attachments/" + attach, null, 404);
  const report = await request(owner, "/professional/cases", {
    label: "Laudo fictício", patientId: patient, appointmentId: visit, city: "", identification: "",
    demand: "", procedure: "", analysis: "", conclusion: "", references: ""
  }, 201);
  const history = await request(owner, ws + "?patient=" + patient);
  assert.equal(history.progress.find((item) => item.id === retro).date, "2019-03-01");
  assert.equal(history.progress.find((item) => item.id === retro).created, today);
  assert.equal(history.plans[0].date, "2019-03-01");
  assert.equal(history.milestones[0].type, "contact");
  const historical = await request(owner, ws + "/patients/" + patient + "/timeline?from=2019-01-01&to=2019-12-31");
  assert.deepEqual(historical.progress.map((item) => item.id), [retro]);
  assert.equal(historical.plans.length, 1);
  assert.equal(historical.appointments.length, 0);
  assert.deepEqual(history.documents.map(({ id }) => id).sort(), [attach, report.id].sort());
  assert.ok(history.appointments.some((item) => item.id === previous && item.status === "completed"));
  const portalView = await request(portal.session, "/patient");
  assert.equal(portalView.reports.length, 0);
  assert.ok(!JSON.stringify(portalView).includes(privateText));
  assert.equal(portalView.progress, undefined);

  const future = localDay(new Date(Date.now() + 7 * 86400000));
  await rows("INSERT INTO availabilities(weekday,start_time,end_time,slot_minutes,owner_id) VALUES(?,'08:00','11:00',50,?)",
    [new Date(future + "T12:00:00").getDay(), ownerId]);
  const input = { patientId: patient, mode: "Presencial", date: future, startTime: "08:00", returnFor: visit };
  const returned = await request(owner, ws + "/appointments", input, 201);
  await request(owner, ws + "/appointments", input, 409);
  await request(owner, ws + "/appointments", { ...input, startTime: "08:50", replaces: returned.id }, 201);
  const futureVisits = (await request(owner, ws)).appointments.filter((item) => item.date === future);
  assert.deepEqual(futureVisits.map(({ status, returnFor }) => [status, returnFor]), [["cancelled", visit], ["scheduled", visit]]);
  await request(owner, "/professional/patients/" + patient + "/access", { action: "archive", confirmed: true }, 204);
  await request(owner, progressUrl + "/addenda", { id: randomUUID(), text: "Adendo bloqueado" }, 409);
  await request(owner, ws + "/plans", { id: randomUUID(), patientId: patient, date: today, goals: "Bloqueado", next: "Bloqueado" }, 409);
  assert.ok((await request(owner, record)).progress.find((item) => item.id === id).finalized);
  assert.ok(await one("SELECT id FROM security_audit_events WHERE actor=? AND action='workspace_notes_read' AND target=?", [ownerId, visit]));
});
