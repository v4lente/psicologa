import { Router } from "express";
import bcrypt from "bcryptjs";
import { TOTP, Secret } from "otpauth";
import { rateLimit } from "express-rate-limit";
import nodemailer from "nodemailer";
import {
  db,
  env,
  one,
  rows,
  check,
  wrap,
  log,
  z,
  int,
  transaction,
  secret,
  digest,
  seal,
  reveal,
  features,
  patientFor,
  age,
  timeline
} from "./common.js";
import { readSession, startSession, endSession } from "./sessions.js";
import { authMiddleware } from "../../shared/middlewares/authMiddleware.js";

const email = z.string().trim().email().max(150).toLowerCase();
const password = z
  .string()
  .min(12)
  .max(72)
  .refine((x) => Buffer.byteLength(x) <= 72);
const code = z.string().regex(/^\d{6}$/);
const token = z.string().length(43);
function otp(secret, label) {
  return new TOTP({ issuer: "Thais Coletto", label, secret, period: 30, digits: 6 });
}
function enrollment(label) {
  const key = new Secret({ size: 20 }).base32;
  return { key, uri: otp(key, label).toString() };
}
function verify(key, value, last = -1) {
  const timestamp = Date.now();
  const delta = otp(key, "Conta").validate({ token: code.parse(value), timestamp, window: 1 });
  const step = Math.floor(timestamp / 30000) + delta;
  check(delta !== null && step > Number(last), "Código inválido ou já utilizado. Aguarde o próximo.", 401);
  return step;
}
const limiter = rateLimit({
  windowMs: 15 * 60000,
  limit: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Muitas tentativas. Tente mais tarde." }
});
function mailer() {
  const { SMTP_HOST, SMTP_PORT = "465", SMTP_USER, SMTP_PASSWORD, SMTP_FROM } = process.env;
  const required = ["SMTP_HOST", "SMTP_USER", "SMTP_PASSWORD", "SMTP_FROM"];
  const missing = required.filter((name) => !process.env[name]?.trim());
  if (missing.length) console.warn("smtp_config_missing", missing.join(", "));
  check(
    !missing.length,
    "Configure o envio de e-mail antes de convidar.",
    503
  );
  const port = Number(SMTP_PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    console.warn("smtp_port_invalid");
    check(false, "Confira a porta SMTP.", 503);
  }
  const transport = nodemailer.createTransport({
    host: SMTP_HOST,
    port,
    secure: port === 465,
    requireTLS: true,
    auth: { user: SMTP_USER, pass: SMTP_PASSWORD }
  });
  return { transport, from: SMTP_FROM };
}
async function sendLink(to, purpose, value) {
  const { transport, from } = mailer();
  const path = purpose === "patient" ? "/paciente/ativar" : "/conta/ativar";
  const url = new URL(path, env.frontendOriginPrimary);
  if (env.nodeEnv === "production" && url.protocol !== "https:") {
    console.warn("account_link_requires_https");
    check(false, "Configure HTTPS.", 503);
  }
  url.hash = value;
  try {
    await transport.sendMail({
      to,
      from,
      subject: "Acesso à sua conta",
      text:
        "Para continuar, abra o link de uso único em até 30 minutos. Se não solicitou o acesso, ignore esta mensagem.\n" +
        url.href
    });
  } catch (error) {
    const code = /^[A-Z][A-Z0-9_]{1,39}$/.test(error?.code || "") ? error.code : "UNKNOWN";
    const status = Number.isInteger(error?.responseCode) ? error.responseCode : undefined;
    console.warn("smtp_send_failed", { code, status });
    throw error;
  }
}
export async function notifyRelease(patient, actor) {
  if (process.env.PORTAL_NOTIFY !== "true") return;
  const u = await one(
    "SELECT email FROM users u JOIN patient_portal_accounts p ON u.id=p.user_id JOIN platform_accounts a ON u.id=a.user_id WHERE p.patient_id=? AND a.active=1",
    [patient]
  );
  if (!u) return;
  const { transport, from } = mailer();
  await transport.sendMail({
    to: u.email,
    from,
    subject: "Atualização na sua conta",
    text: "Há uma atualização disponível. Entre na área do paciente pelo site da clínica para consultar."
  });
  await log(actor, "portal_notified", patient);
}
export async function invite(actor, purpose, target, { patient = null, user = null } = {}, send = sendLink) {
  const value = secret(),
    hash = digest(value);
  await transaction(async (conn) => {
    if (patient) {
      const p = await patientFor(actor, patient, conn, false, true);
      check(p.primary, "Acesso restrito ao responsável.", 403);
      check(
        env.portal && p.portalAvailable && p.email === target.email && age(p.birth) >= 18,
        "Confira a idade e o e-mail do paciente.",
        422
      );
      await timeline(actor, patient, "invited", null, conn);
    }
    if (user) await one("SELECT id FROM users WHERE id=? FOR UPDATE", [user], conn);
    await rows(
      "UPDATE patient_invitations SET used_at=UTC_TIMESTAMP() WHERE purpose=? AND (patient_id=? OR user_id=?) AND used_at IS NULL",
      [purpose, patient, user],
      conn
    );
    await rows(
      "INSERT INTO patient_invitations(digest,purpose,patient_id,user_id,target,expires) VALUES(?,?,?,?,?,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 30 MINUTE))",
      [hash, purpose, patient, user, seal(target, "invite:" + value)],
      conn
    );
    await log(actor, "invite_" + purpose, patient || user, conn);
  });
  try {
    await send(target.email, purpose, value);
  } catch (err) {
    await rows("DELETE FROM patient_invitations WHERE digest=?", [hash]);
    check(false, "Não foi possível enviar o e-mail. Confira o SMTP e reenvie o convite.", 503);
  }
}
async function invitation(value, conn = db, lock = true) {
  const row = await one(
    "SELECT * FROM patient_invitations WHERE digest=? AND used_at IS NULL AND expires>UTC_TIMESTAMP()" +
      (lock ? " FOR UPDATE" : ""),
    [digest(token.parse(value))],
    conn
  );
  check(row, "Link inválido ou expirado.", 410);
  return { ...row, target: reveal(row.target, "invite:" + value) };
}
export const accounts = Router();
accounts.get(
  "/auth/session",
  wrap(async (req, res) => res.json({ features: features(), user: await readSession(req) }))
);
accounts.post("/auth/logout", wrap(endSession));
accounts.post(
  "/auth/login",
  limiter,
  wrap(async (req, res) => {
    const input = z
      .object({ email, password: z.string().min(6).max(150), code: code.optional() })
      .parse(req.body);
    const account = await one(
      "SELECT u.*,a.mfa,a.last_step FROM users u JOIN platform_accounts a ON a.user_id=u.id WHERE email=? AND a.active=1",
      [input.email]
    );
    check(
      account && (await bcrypt.compare(input.password, account.password_hash)),
      "Credenciais inválidas.",
      401
    );
    const id = account.id;
    if (!account.mfa) {
      // Only migrated accounts can enroll on first password login.
      check(
        account.role === "admin" && input.password !== "admin123" && input.password.length >= 12,
        "Redefina sua senha pelo e-mail antes de continuar.",
        403
      );
      const setup = enrollment(account.email);
      await rows("UPDATE platform_accounts SET mfa=? WHERE user_id=? AND mfa IS NULL", [
        seal({ pending: true, key: setup.key }, "mfa:" + id),
        id
      ]);
    }
    const stored = account.mfa || (await one("SELECT mfa FROM platform_accounts WHERE user_id=?", [id])).mfa;
    const mfa = reveal(stored, "mfa:" + id);
    if (!input.code)
      return res.json({
        challenge: true,
        ...(mfa.pending ? { key: mfa.key, uri: otp(mfa.key, account.email).toString() } : {})
      });
    const step = verify(mfa.key, input.code, account.last_step);
    const result = await rows(
      "UPDATE platform_accounts SET mfa=?,last_step=? WHERE user_id=? AND active=1 AND mfa=? AND (last_step IS NULL OR last_step<?)",
      [seal({ key: mfa.key }, "mfa:" + id), step, id, stored, step]
    );
    check(result.affectedRows, "Código já utilizado.", 401);
    await startSession(id, req, res);
  })
);
accounts.post(
  "/auth/recover",
  limiter,
  wrap(async (req, res) => {
    const addr = email.parse(req.body.email);
    const user = await one(
      "SELECT u.id FROM users u JOIN platform_accounts a ON u.id=a.user_id WHERE email=? AND active=1",
      [addr]
    );
    if (user)
      invite(user.id, "reset", { email: addr }, { user: user.id }).catch(() =>
        console.warn("recovery_mail_failed")
      );
    res.sendStatus(202);
  })
);
accounts.post(
  "/auth/activation",
  limiter,
  wrap(async (req, res) => {
    const value = token.parse(req.body.token);
    const data = await transaction(async (conn) => {
      const { target, purpose, user_id } = await invitation(value, conn);
      if (purpose === "patient") check(env.portal);
      if (purpose === "reset") {
        const account = await one("SELECT mfa FROM platform_accounts WHERE user_id=?", [user_id], conn);
        if (account?.mfa && !reveal(account.mfa, "mfa:" + user_id).pending) return { purpose };
      }
      if (!target.setup) {
        target.setup = enrollment(target.email);
        await rows(
          "UPDATE patient_invitations SET target=? WHERE digest=?",
          [seal(target, "invite:" + value), digest(value)],
          conn
        );
      }
      return { purpose, ...target.setup };
    });
    res.json(data);
  })
);
accounts.post(
  "/auth/activate",
  limiter,
  wrap(async (req, res) => {
    const input = z.object({ token, password, code }).parse(req.body);
    const hashed = await bcrypt.hash(input.password, 12);
    await transaction(async (conn) => {
      const pending = await invitation(input.token, conn, false);
      const patientRecord =
        pending.purpose === "patient"
          ? await patientFor(pending.target.owner, pending.patient_id, conn, false, true)
          : null;
      const { target, purpose, patient_id, user_id } = await invitation(input.token, conn);
      const patient = purpose === "patient";
      let id = user_id,
        key = target.setup?.key,
        last = null;
      if (purpose === "reset") {
        const u = await one(
          "SELECT a.mfa,a.last_step FROM platform_accounts a JOIN users u ON u.id=a.user_id WHERE u.id=? AND email=? AND active=1 FOR UPDATE",
          [id, target.email],
          conn
        );
        check(u);
        if (u.mfa && !reveal(u.mfa, "mfa:" + id).pending) {
          key = reveal(u.mfa, "mfa:" + id).key;
          last = u.last_step;
        }
      } else if (patient) {
        check(env.portal);
        const p = patientRecord;
        check(
          p.primary &&
            p.portalAvailable &&
            (await one(
              "SELECT 1 FROM platform_accounts WHERE user_id=? AND active=1",
              [target.owner],
              conn
            )) &&
            p.email === target.email &&
            age(p.birth) >= 18,
          "Vínculo inválido.",
          409
        );
        const result = await rows(
          "INSERT INTO users(name,email,password_hash,role) VALUES(?,?,?,'patient')",
          ["Paciente", p.email, hashed],
          conn
        );
        id = result.insertId;
        await rows("INSERT INTO patient_portal_accounts VALUES(?,?)", [patient_id, id], conn);
        await rows("INSERT INTO user_roles VALUES(?,'patient')", [id], conn);
        await rows("INSERT INTO platform_accounts(user_id) VALUES(?)", [id], conn);
        await timeline(target.owner, patient_id, "activated", null, conn, id);
      } else {
        const a = await one("SELECT active FROM platform_accounts WHERE user_id=? FOR UPDATE", [id], conn);
        check(a && !a.active, "Conta já ativada.", 409);
      }
      check(key, "Abra o convite novamente.", 409);
      const step = verify(key, input.code, last);
      await rows("UPDATE users SET password_hash=? WHERE id=?", [hashed, id], conn);
      await rows(
        "UPDATE platform_accounts SET active=1,mfa=?,last_step=? WHERE user_id=?",
        [seal({ key }, "mfa:" + id), step, id],
        conn
      );
      await rows(
        "UPDATE patient_invitations SET used_at=UTC_TIMESTAMP() WHERE digest=? OR user_id=?",
        [digest(input.token), id],
        conn
      );
      await rows("DELETE FROM platform_sessions WHERE user_id=?", [id], conn);
      await log(id, "activated_" + purpose, null, conn);
    });
    res.sendStatus(204);
  })
);
accounts.post(
  "/auth/password",
  authMiddleware,
  limiter,
  wrap(async (req, res) => {
    const input = z.object({ current: z.string(), password, code }).parse(req.body);
    const id = req.user.sub;
    await transaction(async (conn) => {
      const a = await one(
        "SELECT u.password_hash,a.mfa,a.last_step FROM users u JOIN platform_accounts a ON a.user_id=u.id WHERE u.id=? FOR UPDATE",
        [id],
        conn
      );
      check(await bcrypt.compare(input.current, a.password_hash), "Senha inválida.", 401);
      const step = verify(reveal(a.mfa, "mfa:" + id).key, input.code, a.last_step);
      await rows(
        "UPDATE users SET password_hash=? WHERE id=?",
        [await bcrypt.hash(input.password, 12), id],
        conn
      );
      await rows("UPDATE platform_accounts SET last_step=? WHERE user_id=?", [step, id], conn);
      await rows("DELETE FROM platform_sessions WHERE user_id=?", [id], conn);
      await rows("DELETE FROM patient_invitations WHERE user_id=?", [id], conn);
      await log(id, "password_change", null, conn);
    });
    await endSession(req, res);
  })
);
export const professionals = Router();
professionals.get(
  "/",
  wrap(async (req, res) =>
    res.json(
      await rows(
        "SELECT u.id,u.name,u.email,u.role='admin' AS admin,p.crp,a.active,a.mfa IS NOT NULL AS enrolled FROM users u JOIN clinical_profiles p ON p.owner_id=u.id JOIN platform_accounts a ON a.user_id=u.id ORDER BY u.name"
      )
    )
  )
);
professionals.post(
  "/",
  wrap(async (req, res) => {
    const data = z
      .object({
        name: z.string().trim().min(2).max(120),
        email,
        crp: z.string().regex(/^\d{2}\/\d{3,10}$/),
        verified: z.literal(true)
      })
      .parse(req.body);
    const id = await transaction(async (conn) => {
      const result = await rows(
        "INSERT INTO users(name,email,password_hash,role) VALUES(?,?,?,'professional')",
        [data.name, data.email, await bcrypt.hash(secret(), 12)],
        conn
      );
      const id = result.insertId;
      await rows("INSERT INTO platform_accounts(user_id,active) VALUES(?,0)", [id], conn);
      await rows("INSERT INTO user_roles VALUES(?,'professional')", [id], conn);
      await rows("INSERT INTO clinical_profiles VALUES(?,?)", [id, data.crp], conn);
      await log(req.user.sub, "professional_created", id, conn);
      return id;
    });
    await invite(req.user.sub, "professional", { email: data.email }, { user: id });
    res.status(201).json({ id });
  })
);
professionals.post(
  "/:id/:action",
  wrap(async (req, res) => {
    const id = int.parse(req.params.id),
      action = z.enum(["invite", "enable", "disable"]).parse(req.params.action);
    const u = await one(
      "SELECT u.email,a.mfa FROM users u JOIN platform_accounts a ON a.user_id=u.id WHERE u.id=? AND u.role='professional'",
      [id]
    );
    check(u);
    if (action === "invite") {
      check(!u.mfa, "Conta já ativada.", 409);
      await invite(req.user.sub, "professional", { email: u.email }, { user: id });
    } else {
      check(action === "disable" || u.mfa, "Conta pendente.", 409);
      await transaction(async (conn) => {
        await rows("UPDATE platform_accounts SET active=? WHERE user_id=?", [action === "enable", id], conn);
        await rows("DELETE FROM platform_sessions WHERE user_id=?", [id], conn);
        await rows("DELETE FROM patient_invitations WHERE user_id=?", [id], conn);
        await log(req.user.sub, "professional_" + action, id, conn);
      });
    }
    res.sendStatus(204);
  })
);
