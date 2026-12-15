import { db, env, check, one, rows, digest, secret, log, features } from "./common.js";
const production = env.nodeEnv === "production";
const cookie = production ? "__Host-clinic" : "clinic";
const options = { httpOnly: true, secure: production, sameSite: "strict", path: "/" };
function sessionHash(req) {
  const value = (req.headers.cookie || "")
    .split(";")
    .map((x) => x.trim())
    .find((x) => x.startsWith(cookie + "="));
  return value ? digest(value.slice(cookie.length + 1)) : null;
}
export async function identity(id, conn = db) {
  const account = await one(
    "SELECT u.id,u.name,u.email,u.role FROM users u JOIN platform_accounts a ON a.user_id=u.id AND a.active=1 WHERE u.id=?",
    [id],
    conn
  );
  check(account, "Sessão inválida.", 401);
  const roles = (await rows("SELECT role FROM user_roles WHERE user_id=?", [id], conn)).map((x) => x.role);
  check(roles.length && (env.portal || !roles.includes("patient")), "Acesso indisponível.", 403);
  return { ...account, sub: id, roles, features: features() };
}
export async function readSession(req) {
  const hash = sessionHash(req);
  if (!hash) return null;
  const s = await one(
    "SELECT user_id FROM platform_sessions JOIN platform_accounts USING(user_id) WHERE active=1 AND digest=? AND expires>UTC_TIMESTAMP()",
    [hash]
  );
  return s ? identity(s.user_id) : null;
}
export async function startSession(id, req, res) {
  const user = await identity(id),
    value = secret();
  await rows("DELETE FROM platform_sessions WHERE expires<=UTC_TIMESTAMP() OR digest=?", [sessionHash(req)]);
  await rows("INSERT INTO platform_sessions VALUES(?,?,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 8 HOUR))", [
    digest(value),
    id
  ]);
  await log(id, "login");
  res.cookie(cookie, value, { ...options, maxAge: 8 * 3600000 }).json({ user });
}
export async function endSession(req, res) {
  await rows("DELETE FROM platform_sessions WHERE digest=?", [sessionHash(req)]);
  res.clearCookie(cookie, options).sendStatus(204);
}
export function protectWrites(req, res, next) {
  if (!req.path.startsWith("/public/")) res.set("Cache-Control", "private, no-store");
  if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    const origin = req.get("Origin");
    check(
      req.get("X-Clinic-Request") === "1" &&
        (!origin ||
          env.frontendOrigin
            .split(",")
            .map((v) => v.trim())
            .includes(origin)),
      "Origem inválida.",
      403
    );
  }
  next();
}
