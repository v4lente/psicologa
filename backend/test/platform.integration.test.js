import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { TOTP } from "otpauth";
import { once } from "node:events";
import { inflateSync } from "node:zlib";

function assertPdfPageLabel(pdf, label, present) {
  const source = pdf.toString("latin1");
  const pageCount = [...source.matchAll(/\/Type \/Page\b/g)].length;
  assert.ok(pageCount > 1, "A amostra deve ter múltiplas páginas");
  let count = 0;
  for (const [, compressed] of source.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)) {
    const content = inflateSync(Buffer.from(compressed, "latin1")).toString();
    if (
      [...content.matchAll(/\[([^\]]+)\] TJ/g)].some(([, operation]) => {
        const bytes = [...operation.matchAll(/<([a-f\d]+)>/gi)].map((match) => match[1]).join("");
        return Buffer.from(bytes, "hex").toString("latin1") === label;
      })
    )
      count++;
  }
  assert.equal(count, present ? pageCount : 0);
}

test(
  "V3 — modelos, isolamento, agenda, convite e liberação de laudos",
  { skip: process.env.RUN_PLATFORM_INTEGRATION !== "1" },
  async (t) => {
    const { fixture, cookie } = await import("../test-support/platform-fixture.js");
    const { rows, one, db, env, seal, reveal } = await import("../src/modules/platform/common.js");
    const { invite } = await import("../src/modules/platform/accounts.js");
    const { cleanImage, sections } = await import("../src/modules/platform/document.js");
    const { default: sharp } = await import("sharp");
    const { app } = await import("../src/app.js");
    t.after(() => db.end());
    const { migratePatientCare } = await import("../src/scripts/migrate-patient-care.js");
    const adminId = await fixture({ includePatientCare: false });
    const legacyId = randomUUID();
    const legacy = {
      name: "Paciente legado",
      birth: "1975-01-01",
      start: "2022-01-01",
      end: "2023-01-01",
      status: "closed"
    };
    await rows("INSERT INTO patients(id,details,archived) VALUES(?,?,1)", [
      legacyId,
      seal(legacy, "patient:" + legacyId)
    ]);
    await rows("INSERT INTO patient_professionals(patient_id,owner_id) VALUES(?,?)", [legacyId, adminId]);
    const extra = await rows(
      "INSERT INTO users(name,email,password_hash,role) VALUES('Legado',?,'invalid','professional')",
      [randomUUID() + "@example.test"]
    );
    await rows("INSERT INTO clinical_profiles VALUES(?,'00/12345')", [extra.insertId]);
    await rows("INSERT INTO patient_professionals(patient_id,owner_id) VALUES(?,?)", [
      legacyId,
      extra.insertId
    ]);
    await assert.rejects(migratePatientCare(), /Confira os vínculos/);
    assert.equal(
      (await one("SELECT primary_owner_id FROM patients WHERE id=?", [legacyId])).primary_owner_id,
      null
    );
    await rows("DELETE FROM patient_professionals WHERE patient_id=? AND owner_id=?", [
      legacyId,
      extra.insertId
    ]);
    await migratePatientCare();
    await migratePatientCare();
    const migrated = await one(
      "SELECT p.details,p.primary_owner_id,pp.care,pp.archived FROM patients p JOIN patient_professionals pp ON pp.patient_id=p.id WHERE p.id=?",
      [legacyId]
    );
    assert.equal(migrated.primary_owner_id, adminId);
    assert.equal(migrated.archived, 1);
    assert.deepEqual(reveal(migrated.details, "patient:" + legacyId), {
      name: legacy.name,
      birth: legacy.birth
    });
    assert.deepEqual(reveal(migrated.care, "care:" + legacyId + ":" + adminId), {
      start: legacy.start,
      end: legacy.end,
      status: legacy.status
    });
    const admin = await cookie(adminId);
    assert.ok(env.templates && env.portal && !env.googleClientId && !env.whatsappEnabled);
    const srv = app.listen(0, "127.0.0.1");
    await once(srv, "listening");
    t.after(() => srv.close());
    const origin = "http://127.0.0.1:" + srv.address().port + "/api";
    async function request(who, path, body, status = 200, method = body ? "POST" : "GET", headers = {}) {
      const pdf = Buffer.isBuffer(body);
      const response = await fetch(origin + path, {
        method,
        headers: {
          cookie: who || "",
          "X-Clinic-Request": "1",
          "Content-Type": pdf ? "application/pdf" : "application/json",
          ...headers
        },
        body: pdf ? body : body ? JSON.stringify(body) : undefined
      });
      const data = response.headers.get("content-type")?.startsWith("application/pdf")
        ? Buffer.from(await response.arrayBuffer())
        : await response.text();
      assert.equal(response.status, status, method + " " + path + " " + String(data).slice(0, 400));
      if (response.status === 200 && path === "/auth/login") return response.headers.get("set-cookie");
      return Buffer.isBuffer(data) || !data ? data : JSON.parse(data);
    }
    async function actor(role) {
      const { insertId: id } = await rows(
        "INSERT INTO users(name,email,password_hash,role) VALUES('Fictício',?,'invalid',?)",
        [randomUUID() + "@example.test", role]
      );
      await rows("INSERT INTO user_roles VALUES(?,?)", [id, role]);
      await rows("INSERT INTO platform_accounts(user_id) VALUES(?)", [id]);
      if (role === "professional") await rows("INSERT INTO clinical_profiles VALUES(?,'00/12345')", [id]);
      return { id, session: await cookie(id) };
    }
    const { id, session: pro } = await actor("professional"),
      { id: otherId, session: other } = await actor("professional");
    const patientUrl = "/professional/patients",
      models = "/admin/templates",
      library = "/professional/templates";
    await request("", patientUrl, null, 401);
    await request((await actor("admin")).session, patientUrl, null, 403);
    await request(pro, models, null, 403);
    await request(pro, patientUrl, {}, 403, "POST", { "X-Clinic-Request": "" });
    const email = randomUUID() + "@example.test",
      patient = { name: "Paciente fictício", email, birth: "1990-04-28", phone: "11999999999" };
    const { id: patientId } = await request(pro, patientUrl, patient, 201);
    const url = patientUrl + "/" + patientId;
    await request(other, url, null, 404);
    const date = "2035-01-02",
      rule = { weekday: 2, startTime: "09:00", endTime: "11:00", slotMinutes: 60 };
    await request(pro, "/admin/availabilities", rule, 201);
    assert.equal((await request(other, "/admin/availabilities")).length, 0);
    const { id: appointmentId } = await request(
      pro,
      url + "/appointments",
      { date, startTime: "09:00" },
      201
    );
    await request(pro, url + "/appointments", { date, startTime: "09:00" }, 409);
    await request(
      other,
      "/admin/appointments/" + appointmentId + "/status",
      { status: "confirmed" },
      404,
      "PATCH"
    );
    const text = {
      type: "text",
      text: "Exemplo",
      marks: [
        { type: "bold" },
        { type: "textStyle", attrs: { color: "#114411", fontFamily: "Times", fontSize: "12pt" } }
      ]
    };
    const doc = (...content) => ({ type: "doc", content: [{ type: "paragraph", content }] });
    const template = {
      name: "Modelo teste",
      category: "Teste",
      fields: [{ key: "campo.motivo", label: "Motivo", type: "text", required: true }],
      sections: Object.fromEntries(sections.map((k) => [k, doc(text)]))
    };
    template.sections.identification = doc(
      { type: "variable", attrs: { key: "paciente.nome" } },
      { type: "variable", attrs: { key: "campo.motivo" } }
    );
    template.sections.analysis.content.push(
      {
        type: "table",
        content: [{ type: "tableRow", content: [{ type: "tableCell", content: doc(text).content }] }]
      },
      { type: "pageBreak" }
    );
    const malformed = structuredClone(template);
    malformed.sections.header.content = [
      { type: "image", attrs: { src: "https://example.test/image", width: 120 } }
    ];
    await request(admin, models, malformed, 422);
    for (const format of ["png", "jpeg", "webp"]) {
      const image = await sharp({ create: { width: 1200, height: 900, channels: 3, background: "white" } })
        .toFormat(format).toBuffer();
      const normalized = await cleanImage(`data:image/${format};base64,${image.toString("base64")}`);
      const metadata = await sharp(Buffer.from(normalized.split(",")[1], "base64")).metadata();
      assert.equal(metadata.format, "png");
      assert.equal(metadata.width, 1100);
      assert.ok(metadata.height <= 900);
    }
    await assert.rejects(cleanImage("data:image/png;base64,AAAA"), { statusCode: 422 });
    const { id: templateId } = await request(admin, models, template, 201);
    await request(pro, library + "/" + templateId, null, 404);
    await request(
      admin,
      models + "/" + templateId + "/publish",
      { version: 1, audience: "selected", owners: [id] },
      204
    );
    await request(other, library + "/" + templateId, null, 404);
    await request(pro, library + "/" + templateId);
    await request(pro, library + "/" + templateId, { ...template, version: 1 }, 409, "PUT");
    const report = {
      label: "Teste",
      city: "São Paulo",
      ...Object.fromEntries(sections.slice(1, -1).map((k) => [k, ""]))
    };
    const create = { ...report, patientId, templateId, appointmentId };
    const { id: caseId } = await request(pro, "/professional/cases", create, 201);
    const path = "/professional/cases/" + caseId;
    await request(admin, models + "/" + templateId, { ...template, name: "Outro", version: 1 }, 200, "PUT");
    await request(admin, models + "/" + templateId + "/archive", {}, 204);
    await request(other, path, null, 404);
    assert.equal((await request(pro, path)).model.name, template.name);
    await request(pro, path + "/finalize", { version: 1, revision: 1 }, 422);
    await request(
      pro,
      path,
      { version: 1, revision: 1, report: { ...report, values: { "campo.motivo": "Exemplo" } } },
      200,
      "PUT"
    );
    const preview = await request(pro, path + "/preview", {
      ...report,
      values: { "campo.motivo": "Exemplo" }
    });
    const draftMark = "RASCUNHO \x97 SEM ASSINATURA";
    assertPdfPageLabel(preview, draftMark, true);
    const sample = await request(admin, models + "/preview", template);
    assertPdfPageLabel(sample, "PRÉVIA FICTÍCIA", true);
    assertPdfPageLabel(sample, draftMark, false);
    await request(pro, path + "/finalize", { version: 1, revision: 2 }, 204);
    const release = { release: true, patientId, confirmed: true };
    await request(pro, path + "/1/release", release, 404);
    const pdf = await request(pro, path + "/1/pdf/original");
    assertPdfPageLabel(pdf, draftMark, false);
    const signed = Buffer.concat([pdf, Buffer.from("\n% assinatura ficticia\n%%EOF\n")]);
    await request(pro, path + "/1/attach/assinado", signed, 204, "POST", {
      "X-Report-Revision": "3",
      "X-Manual-Review": "confirmed"
    });
    let token;
    await invite(id, "patient", { owner: id, email }, { patient: patientId }, async (to, purpose, v) => {
      token = v;
    });
    const setup = await request("", "/auth/activation", { token });
    const otp = new TOTP({ secret: setup.key }),
      password = randomUUID();
    const activatedAt = Date.now();
    const activationCode = otp.generate({ timestamp: activatedAt });
    await request("", "/auth/activate", { token, password, code: activationCode }, 204);
    await request("", "/auth/activation", { token }, 410);
    await request("", "/auth/login", { email, password, code: activationCode }, 401);
    const session = (
      await request("", "/auth/login", {
        email,
        password,
        code: otp.generate({ timestamp: activatedAt + 30000 })
      })
    ).split(";")[0];
    assert.match(session, /^clinic=/);
    await request(session, patientUrl, null, 403);
    const portal = await request(session, "/patient");
    assert.equal(portal.reports.length, 0);
    assert.equal(portal.appointments.length, 1);
    assert.equal(portal.appointments[0].email, undefined);
    const download = "/patient/reports/" + caseId + "/1";
    await request(session, download, null, 404);
    await request(pro, path + "/1/release", release, 204);
    await request(other, path + "/1/release", release, 404);
    assert.deepEqual(await request(session, download), signed);
    const another = await actor("patient");
    const twin = await request(pro, patientUrl, { ...patient, email: randomUUID() + "@example.test" }, 201);
    await rows("INSERT INTO patient_portal_accounts VALUES(?,?)", [twin.id, another.id]);
    await request(another.session, download, null, 404);
    assert.deepEqual((await request(another.session, "/patient")).reports, []);
    await request(pro, path + "/1/release", { ...release, release: false }, 204);
    await request(session, download, null, 404);
    await request(
      pro,
      "/admin/appointments/" + appointmentId + "/status",
      { status: "cancelled" },
      204,
      "PATCH"
    );
    const slots = await request(pro, "/professional/slots?date=" + date);
    assert.equal(slots[0].startTime, "09:00");
    await request(pro, url + "/appointments", { date, startTime: "09:00" }, 201);
    await request(
      pro,
      "/admin/appointments/" + appointmentId + "/status",
      { status: "scheduled" },
      409,
      "PATCH"
    );
    assert.ok((await request(pro, url)).events.some((e) => e.action === "portal_download"));
    const legacyAppointment = await rows(
      "INSERT INTO appointments(patient_name,email,phone,date,start_time,end_time,status,owner_id) VALUES (?,?,?,'2022-04-03','10:00:00','11:00:00','completed',?)",
      [patient.name, email, patient.phone, id]
    );
    await request(
      pro,
      url + "/link",
      { kind: "appointment", ref: legacyAppointment.insertId, confirmed: true },
      204
    );
    const history = (await request(pro, url)).events;
    const linkedEvents = history.filter((event) => String(event.ref) === String(legacyAppointment.insertId));
    assert.equal(linkedEvents.length, 1);
    assert.equal(linkedEvents[0].date, "2022-04-03");
    assert.equal(linkedEvents[0].startTime, "10:00");
    assert.equal(linkedEvents[0].status, "completed");
    assert.ok(linkedEvents[0].linkedAt);
    assert.equal(history.at(-1).ref, legacyAppointment.insertId);

    const professionals = url + "/professionals";
    await request(other, professionals, null, 404);
    const options = await request(pro, professionals);
    assert.deepEqual(
      options.find((p) => p.id === otherId),
      { id: otherId, name: "Fictício", crp: "00/12345" }
    );
    await request(pro, professionals, { professionalId: otherId }, 422);
    await request(pro, professionals, { professionalId: otherId, confirmed: true }, 201);
    await request(pro, professionals, { professionalId: otherId, confirmed: true }, 409);
    await request(other, professionals, null, 403);
    const secondary = await request(other, url);
    assert.equal(secondary.patient.name, patient.name);
    assert.equal(secondary.patient.primary, false);
    assert.equal(secondary.account, null);
    assert.deepEqual(secondary.appointments, []);
    assert.deepEqual(secondary.cases, []);
    assert.ok(secondary.events.every((event) => event.action === "professional_link_received"));
    await request(other, path, null, 404);
    await request(other, path + "/1/pdf/assinado", null, 404);
    await request(other, url + "/access", { confirmed: true, action: "disable" }, 403);
    await request(
      other,
      url,
      { status: "paused", start: "2024-01-01", name: "Alteração indevida" },
      204,
      "PUT"
    );
    assert.equal((await request(pro, url)).patient.status, "active");
    await migratePatientCare();
    assert.equal((await request(other, url)).patient.status, "paused");
    assert.equal((await request(other, url)).patient.name, patient.name);
    await request(other, "/admin/availabilities", rule, 201);
    await request(other, url + "/appointments", { date, startTime: "09:00" }, 201);
    assert.equal((await request(session, "/patient")).appointments.length, 4);

    const plain = { ...report, ...Object.fromEntries(sections.slice(1, -1).map((k) => [k, "Exemplo"])) };
    const { id: pendingId } = await request(pro, "/professional/cases", { ...plain, patientId }, 201);
    const pending = "/professional/cases/" + pendingId;
    const longPreview = await request(pro, pending + "/preview", {
      ...plain,
      analysis: "Exemplo ".repeat(1200)
    });
    assertPdfPageLabel(longPreview, draftMark, true);
    const { id: readyId } = await request(pro, "/professional/cases", { ...plain, patientId }, 201);
    const ready = "/professional/cases/" + readyId;
    await request(pro, ready + "/finalize", { version: 1, revision: 1 }, 204);
    const { id: newCaseId } = await request(other, "/professional/cases", { ...plain, patientId }, 201);
    const newCase = "/professional/cases/" + newCaseId;
    await request(other, newCase + "/finalize", { version: 1, revision: 1 }, 204);
    const otherSigned = Buffer.concat([
      await request(other, newCase + "/1/pdf/original"),
      Buffer.from("\n% conferido\n%%EOF\n")
    ]);
    await request(other, newCase + "/1/attach/assinado", otherSigned, 204, "POST", {
      "X-Report-Revision": "2",
      "X-Manual-Review": "confirmed"
    });
    await request(pro, path + "/1/release", release, 204);
    await request(other, newCase + "/1/release", release, 204);
    assert.equal((await request(session, "/patient")).reports.length, 2);
    await request(pro, url + "/access", { confirmed: true, action: "archive" }, 204);
    assert.ok((await request(pro, pending)).patient.archived);
    assert.equal((await request(other, url)).patient.archived, false);
    await request(session, "/patient");
    await request(pro, "/professional/cases", { ...plain, patientId }, 409);
    await request(pro, pending, { version: 1, revision: 1, report: plain }, 409, "PUT");
    await request(pro, pending + "/finalize", { version: 1, revision: 1 }, 409);
    await request(pro, path + "/revise", { version: 1, revision: 4 }, 409);
    await request(pro, ready + "/1/attach/assinado", signed, 409, "POST", {
      "X-Report-Revision": "2",
      "X-Manual-Review": "confirmed"
    });
    await request(pro, path + "/1/attach/recibo", otherSigned, 409, "POST", {
      "X-Report-Revision": "4",
      "X-Manual-Review": "confirmed"
    });
    assert.deepEqual(await request(pro, path + "/1/pdf/assinado"), signed);
    await request(pro, path + "/1/release", release, 409);
    await request(pro, path + "/1/release", { ...release, release: false }, 204);
    await request(session, download, null, 404);
    assert.deepEqual(await request(session, "/patient/reports/" + newCaseId + "/1"), otherSigned);
    await request(other, url + "/access", { confirmed: true, action: "archive" }, 204);
    await request(session, "/patient", null, 401);
    await request(pro, url + "/access", { confirmed: true, action: "restore" }, 204);
    assert.equal((await request(pro, url)).account, "disabled");
    await request(pro, url + "/access", { confirmed: true, action: "enable" }, 204);
    const account = await one("SELECT user_id FROM patient_portal_accounts WHERE patient_id=?", [patientId]);
    await request(await cookie(account.user_id), "/patient");
    assert.ok(
      !(await one("SELECT details FROM patients WHERE id=?", [patientId])).details.includes(
        Buffer.from(patient.name)
      )
    );
  }
);
