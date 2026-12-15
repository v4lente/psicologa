import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { TOTP } from "otpauth";
import { once } from "node:events";

test(
  "V3 — modelos, isolamento, agenda, convite e liberação de laudos",
  { skip: process.env.RUN_PLATFORM_INTEGRATION !== "1" },
  async (t) => {
    const { fixture, cookie } = await import("../test-support/platform-fixture.js");
    const { rows, one, db, env } = await import("../src/modules/platform/common.js");
    const { invite } = await import("../src/modules/platform/accounts.js");
    const { sections } = await import("../src/modules/platform/document.js");
    const { app } = await import("../src/app.js");
    t.after(() => db.end());
    const adminId = await fixture(),
      admin = await cookie(adminId);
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
      other = (await actor("professional")).session;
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
    await request(pro, path + "/finalize", { version: 1, revision: 2 }, 204);
    const release = { release: true, patientId, confirmed: true };
    await request(pro, path + "/1/release", release, 404);
    const pdf = await request(pro, path + "/1/pdf/original");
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
    await request("", "/auth/activate", { token, password, code: otp.generate() }, 204);
    await request("", "/auth/activation", { token }, 410);
    await request("", "/auth/login", { email, password, code: otp.generate() }, 401);
    const session = (
      await request("", "/auth/login", {
        email,
        password,
        code: otp.generate({ timestamp: Date.now() + 30000 })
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
    await request(pro, url + "/access", { confirmed: true, action: "archive" }, 204);
    await request(session, "/patient", null, 401);
    assert.ok(
      !(await one("SELECT details FROM patients WHERE id=?", [patientId])).details.includes(
        Buffer.from(patient.name)
      )
    );
  }
);
