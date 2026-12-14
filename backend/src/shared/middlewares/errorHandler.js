import { AppError } from "../errors/AppError.js";

export function errorHandler(err, req, res, next) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      error: err.message,
      details: err.details
    });
  }

  if (err?.name === "ZodError") {
    return res.status(422).json({
      error: "Dados invalidos",
      details: err.issues
    });
  }

  if (err?.code === "ER_DUP_ENTRY") {
    return res.status(409).json({ error: "Registro duplicado" });
  }

  if (err?.type === "entity.too.large") return res.status(413).json({ error: "Arquivo ou requisição acima do limite." });

  // Never log clinical SQL parameters, upload bytes or request bodies.
  if (req.originalUrl.startsWith("/api/professional/")) console.error("clinical_request_failed", err?.name, err?.code);
  else console.error(err);
  return res.status(500).json({ error: "Erro interno do servidor" });
}
