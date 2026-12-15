import { readSession } from "../../modules/platform/sessions.js";
import jwt from "jsonwebtoken";
import { env } from "../../config/env.js";
import { AppError } from "../errors/AppError.js";

export function authMiddleware(req, res, next) {
  if (req.user) return next();
  if (env.platform)
    return readSession(req)
      .then((user) => {
        if (!user) throw new AppError("Entre novamente.", 401);
        req.user = user;
        next();
      })
      .catch(next);
  const authHeader = req.headers.authorization || "";
  const [scheme, token] = authHeader.split(" ");

  if (scheme !== "Bearer" || !token) {
    throw new AppError("Nao autorizado", 401);
  }

  try {
    const payload = jwt.verify(token, env.jwtSecret);
    if (payload.role !== "admin") return next(new AppError("Acesso restrito.", 403));
    req.user = payload;
    return next();
  } catch {
    throw new AppError("Token invalido ou expirado", 401);
  }
}
