import { Router } from "express";
import { randomUUID } from "node:crypto";
import {
  env,
  one,
  rows,
  log,
  timeline,
  patientFor,
  age,
  localDay,
  check,
  int,
  uuid,
  seal,
  reveal,
  transaction,
  wrap,
  z,
  features
} from "./common.js";
import { invite, notifyRelease } from "./accounts.js";
import { decrypt, decodeClinicalKey } from "../clinical-documents/clinical.domain.js";
import { createAppointment } from "../appointments/appointments.service.js";
import { createAppointmentSchema } from "../appointments/appointments.schema.js";
import { getSlotsByDate } from "../availability/availability.service.js";

const optional = z.string().trim().max(150).default("");
const details = z
  .object({
    name: z.string().trim().min(3).max(120),
    socialName: optional,
    birth: z
      .string()
      .date()
      .refine((v) => v <= localDay() && age(v) <= 130),
    cpf: z
      .string()
      .regex(/^(?:\d{11}|\d{3}\.\d{3}\.\d{3}-\d{2})?$/)
      .default(""),
    education: optional,
    phone: z.string().trim().max(30).default(""),
    email: z.union([z.string().trim().email().max(150).toLowerCase(), z.literal("")]).default(""),
    address: z.string().trim().max(500).default(""),
    start: z.string().date().or(z.literal("")).default(""),
    end: z.string().date().or(z.literal("")).default(""),
    status: z.enum(["active", "paused", "closed"]).default("active")
  })
  .refine((p) => !p.end || p.end >= p.start);
const verified = z.object({ confirmed: z.literal(true) });
const key = env.platform ? decodeClinicalKey(process.env.CLINICAL_ENCRYPTION_KEY) : null;
const readBody = (row) => JSON.parse(decrypt(key, row.body, row.id + ":" + row.version + ":body"));
const appointmentColumns =
  "a.id,DATE_FORMAT(a.date,'%Y-%m-%d') AS date,TIME_FORMAT(a.start_time,'%H:%i') AS startTime,TIME_FORMAT(a.end_time,'%H:%i') AS endTime,a.status,u.name AS professional,IF(a.status IN ('scheduled','confirmed'),a.google_meet_link,NULL) AS meet";
const appointmentsFor = (patient, owner) =>
  rows(
    "SELECT " +
      appointmentColumns +
      " FROM appointments a JOIN users u ON u.id=a.owner_id WHERE a.patient_id=?" +
      (owner ? " AND a.owner_id=?" : "") +
      " ORDER BY a.date DESC,a.start_time DESC",
    owner ? [patient, owner] : [patient]
  );
export const patients = Router(),
  portal = Router();
patients.get(
  "/patients",
  wrap(async (req, res) => {
    const owner = req.user.sub;
    const list = await rows(
      "SELECT p.* FROM patients p JOIN patient_professionals pp ON pp.patient_id=p.id WHERE pp.owner_id=? ORDER BY p.updated_at DESC",
      [owner]
    );
    await log(owner, "patient_list");
    res.json(
      list.map((row) => {
        const { name, socialName, status, birth } = reveal(row.details, "patient:" + row.id);
        return { id: row.id, name, socialName, birth, status, archived: !!row.archived };
      })
    );
  })
);
patients.post(
  "/patients",
  wrap(async (req, res) => {
    const owner = req.user.sub,
      id = randomUUID(),
      p = details.parse(req.body);
    await transaction(async (conn) => {
      await rows("INSERT INTO patients(id,details) VALUES(?,?)", [id, seal(p, "patient:" + id)], conn);
      await rows("INSERT INTO patient_professionals VALUES(?,?)", [id, owner], conn);
      await timeline(owner, id, "patient_created", null, conn);
    });
    res.status(201).json({ id });
  })
);
patients.get(
  "/patients/:id",
  wrap(async (req, res) => {
    const owner = req.user.sub,
      p = await patientFor(owner, req.params.id),
      id = p.id;
    const cases = features().clinical
      ? await rows(
          "SELECT c.id,c.appointment_id AS appointmentId,v.version,v.status,v.body,r.released_at AS released FROM clinical_cases c JOIN clinical_report_versions v ON c.id=v.case_id LEFT JOIN clinical_report_releases r ON r.case_id=c.id AND r.version=v.version AND r.revoked_at IS NULL WHERE c.patient_id=? AND c.owner_id=? ORDER BY c.updated_at DESC,v.version DESC",
          [id, owner]
        )
      : [];
    const events = await rows(
      `SELECT action,reference_id AS ref,occurred_at AS at FROM patient_timeline_events WHERE patient_id=? AND owner_id=?
 UNION ALL SELECT e.action,CONCAT(e.case_id,' v',e.version),e.occurred_at FROM clinical_audit_events e JOIN clinical_cases c ON c.id=e.case_id WHERE c.patient_id=? AND c.owner_id=? AND e.action NOT IN ('read','list_read') ORDER BY at DESC`,
      [id, owner, id, owner]
    );
    const account = await one(
      "SELECT active,user_id FROM patient_portal_accounts JOIN platform_accounts USING(user_id) WHERE patient_id=?",
      [id]
    );
    await log(owner, "patient_read", id);
    res.json({
      patient: p,
      account: account ? (account.active ? "active" : "disabled") : null,
      appointments: await appointmentsFor(id, owner),
      cases: cases.map((row) => {
        const { body, ...rest } = row;
        return { ...rest, label: readBody(row).label };
      }),
      events
    });
  })
);
patients.put(
  "/patients/:id",
  wrap(async (req, res) => {
    const owner = req.user.sub,
      id = uuid.parse(req.params.id),
      p = details.parse(req.body);
    await transaction(async (conn) => {
      const old = await patientFor(owner, id, conn, true);
      if (p.email !== old.email || old.birth !== p.birth) {
        check(
          !(await one("SELECT 1 FROM patient_portal_accounts WHERE patient_id=?", [id], conn)),
          "E-mail e nascimento vinculados à conta. Confira a identidade antes de alterar o cadastro.",
          409
        );
        await rows("DELETE FROM patient_invitations WHERE patient_id=?", [id], conn);
      }
      await rows("UPDATE patients SET details=? WHERE id=?", [seal(p, "patient:" + id), id], conn);
      await timeline(owner, id, "patient_updated", null, conn);
    });
    res.sendStatus(204);
  })
);
patients.post(
  "/patients/:id/access",
  wrap(async (req, res) => {
    const owner = req.user.sub,
      id = uuid.parse(req.params.id);
    const { action } = verified
      .extend({ action: z.enum(["archive", "restore", "invite", "disable", "enable"]) })
      .parse(req.body);
    if (action === "invite") {
      const p = await patientFor(owner, id, undefined, true);
      check(
        env.portal && age(p.birth) >= 18 && p.email,
        "Confirme o e-mail e a maioridade do paciente.",
        422
      );
      check(
        !(await one("SELECT id FROM users WHERE email=?", [p.email])),
        "E-mail indisponível para convite.",
        409
      );
      await invite(owner, "patient", { email: p.email, owner }, { patient: id });
    } else
      await transaction(async (conn) => {
        await patientFor(owner, id, conn);
        const patient = await one("SELECT archived FROM patients WHERE id=? FOR UPDATE", [id], conn);
        if (action === "restore" || action === "archive")
          await rows("UPDATE patients SET archived=? WHERE id=?", [action === "archive", id], conn);
        const account = await one(
          "SELECT user_id FROM patient_portal_accounts WHERE patient_id=?",
          [id],
          conn
        );
        if (action === "enable")
          check(account && !patient.archived && env.portal, "Conta indisponível.", 409);
        if (action !== "restore") {
          await rows("DELETE FROM patient_invitations WHERE patient_id=?", [id], conn);
          if (account) {
            await rows(
              "UPDATE platform_accounts SET active=? WHERE user_id=?",
              [action === "enable", account.user_id],
              conn
            );
            await rows("DELETE FROM platform_sessions WHERE user_id=?", [account.user_id], conn);
            await rows("DELETE FROM patient_invitations WHERE user_id=?", [account.user_id], conn);
          }
        }
        await timeline(owner, id, action, null, conn);
      });
    res.sendStatus(204);
  })
);
patients.get(
  "/unlinked",
  wrap(async (req, res) => {
    const owner = req.user.sub;
    const cases = features().clinical
      ? await rows(
          "SELECT c.id,v.version,v.body FROM clinical_cases c JOIN clinical_report_versions v ON c.id=v.case_id AND v.version=c.current_version WHERE c.owner_id=? AND c.patient_id IS NULL",
          [owner]
        )
      : [];
    await log(owner, "unlinked_read");
    res.json({
      cases: cases.map((r) => ({ id: r.id, label: readBody(r).label })),
      appointments: await rows(
        "SELECT id,patient_name AS name,email,DATE_FORMAT(date,'%Y-%m-%d') AS date,start_time AS time FROM appointments WHERE owner_id=? AND patient_id IS NULL ORDER BY date DESC",
        [owner]
      )
    });
  })
);
patients.post(
  "/patients/:id/link",
  wrap(async (req, res) => {
    const owner = req.user.sub,
      id = uuid.parse(req.params.id);
    const { kind, ref } = verified
      .extend({ kind: z.enum(["case", "appointment"]), ref: z.union([uuid, z.number().int().positive()]) })
      .parse(req.body);
    const clinical = kind === "case";
    (clinical ? uuid : int).parse(ref);
    check(!clinical || features().clinical);
    await transaction(async (conn) => {
      await patientFor(owner, id, conn, true);
      const result = await rows(
        "UPDATE " +
          (clinical ? "clinical_cases" : "appointments") +
          " SET patient_id=? WHERE id=? AND owner_id=? AND patient_id IS NULL",
        [id, ref, owner],
        conn
      );
      check(result.affectedRows);
      await timeline(owner, id, kind + "_linked", ref, conn);
    });
    res.sendStatus(204);
  })
);
patients.get(
  "/slots",
  wrap(async (req, res) =>
    res.json(await getSlotsByDate(z.string().date().parse(req.query.date), false, req.user.sub))
  )
);
patients.post(
  "/patients/:id/appointments",
  wrap(async (req, res) => {
    const owner = req.user.sub,
      p = await patientFor(owner, req.params.id, undefined, true);
    const payload = createAppointmentSchema.parse({
      date: z.string().date().parse(req.body.date),
      startTime: req.body.startTime,
      patientName: p.name,
      email: p.email,
      phone: p.phone
    });
    res.status(201).json(await createAppointment(payload, { owner, patient: p.id }));
  })
);
patients.post(
  "/cases/:id/:version/release",
  wrap(async (req, res) => {
    check(env.portal && features().clinical);
    const owner = req.user.sub,
      id = uuid.parse(req.params.id),
      version = int.parse(req.params.version);
    const { release, patientId } = verified.extend({ release: z.boolean(), patientId: uuid }).parse(req.body);
    await transaction(async (conn) => {
      const p = await patientFor(owner, patientId, conn, release);
      const row = await one(
        "SELECT v.status FROM clinical_cases c JOIN clinical_report_versions v ON c.id=v.case_id WHERE c.owner_id=? AND c.patient_id=? AND c.id=? AND v.version=? AND v.signed_pdf IS NOT NULL FOR UPDATE",
        [owner, p.id, id, version],
        conn
      );
      check(row && ["signed", "delivered"].includes(row.status));
      if (release) {
        check(age(p.birth) >= 18, "Portal disponível apenas para adultos.", 422);
        await rows(
          "INSERT INTO clinical_report_releases VALUES(?,?,?,UTC_TIMESTAMP(),NULL) ON DUPLICATE KEY UPDATE released_at=UTC_TIMESTAMP(),revoked_at=NULL",
          [id, version, p.id],
          conn
        );
      } else {
        const result = await rows(
          "UPDATE clinical_report_releases SET revoked_at=UTC_TIMESTAMP() WHERE case_id=? AND version=? AND patient_id=? AND revoked_at IS NULL",
          [id, version, p.id],
          conn
        );
        check(result.affectedRows);
      }
      await timeline(owner, p.id, release ? "released" : "revoked", id + " v" + version, conn);
    });
    if (release) notifyRelease(patientId, owner).catch(() => console.warn("portal_notification_failed"));
    res.sendStatus(204);
  })
);
const releasedSql = ` FROM clinical_report_releases r JOIN clinical_cases c ON r.case_id=c.id AND c.patient_id=r.patient_id
 JOIN clinical_report_versions v ON v.case_id=c.id AND v.version=r.version JOIN users u ON u.id=c.owner_id
 WHERE r.patient_id=? AND r.revoked_at IS NULL AND v.signed_pdf IS NOT NULL AND v.status IN ('signed','delivered')`;
portal.use(
  wrap(async (req, res, next) => {
    const row = await one(
      "SELECT p.id,p.details FROM patient_portal_accounts pa JOIN patients p ON pa.patient_id=p.id JOIN platform_accounts a ON pa.user_id=a.user_id WHERE pa.user_id=? AND a.active=1 AND p.archived=0",
      [req.user.sub]
    );
    check(row);
    const p = reveal(row.details, "patient:" + row.id);
    check(age(p.birth) >= 18);
    req.patient = { id: row.id, name: p.socialName || p.name };
    next();
  })
);
portal.get(
  "/",
  wrap(async (req, res) => {
    const { id, name } = req.patient;
    await log(req.user.sub, "portal_open", id);
    const reports = features().clinical
      ? await rows(
          "SELECT c.id,r.version,r.released_at AS released,u.name AS professional" +
            releasedSql +
            " ORDER BY r.released_at DESC",
          [id]
        )
      : [];
    res.json({ name, appointments: await appointmentsFor(id), reports });
  })
);
portal.get(
  "/reports/:id/:version",
  wrap(async (req, res) => {
    check(features().clinical);
    const id = uuid.parse(req.params.id),
      version = int.parse(req.params.version);
    const pdf = await transaction(async (conn) => {
      const row = await one(
        "SELECT v.signed_pdf,c.owner_id" + releasedSql + " AND r.case_id=? AND r.version=? FOR UPDATE",
        [req.patient.id, id, version],
        conn
      );
      check(row);
      await timeline(
        row.owner_id,
        req.patient.id,
        "portal_download",
        id + " v" + version,
        conn,
        req.user.sub
      );
      return decrypt(key, row.signed_pdf, id + ":" + version + ":assinado");
    });
    res
      .type("application/pdf")
      .attachment("laudo-v" + version + ".pdf")
      .send(pdf);
  })
);
