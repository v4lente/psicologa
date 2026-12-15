import { Router } from "express";
import { authRoutes } from "../modules/auth/auth.routes.js";
import { availabilityRoutes } from "../modules/availability/availability.routes.js";
import { appointmentRoutes } from "../modules/appointments/appointments.routes.js";
import { contentRoutes } from "../modules/content/content.routes.js";
import { integrationsRoutes } from "../modules/integrations/integrations.routes.js";

import { createClinicalRoutes } from "../modules/clinical-documents/clinical.routes.js";

import { authMiddleware } from "../shared/middlewares/authMiddleware.js";
import { env, features, requireRole } from "../modules/platform/common.js";
import { protectWrites } from "../modules/platform/sessions.js";
import { accounts, professionals } from "../modules/platform/accounts.js";
import { patients, portal } from "../modules/platform/patients.js";
import { templates } from "../modules/platform/templates.js";
import { workspace } from "../modules/platform/workspace.js";

const router = Router();
if (env.platform) {
  router.use(protectWrites, accounts);
  router.get("/auth/me", authMiddleware, (req, res) => res.json(req.user));
  router.use("/admin", (req, res, next) => {
    if (req.path === "/integrations/google/callback") return next();
    authMiddleware(req, res, (err) => {
      if (err) return next(err);
      const roles = /^\/(appointments|availabilities|integrations)(\/|$)/i.test(req.path)
        ? ["professional"]
        : req.path === "/professional-preview"
          ? ["admin", "professional"]
          : ["admin"];
      requireRole(...roles)(req, res, next);
    });
  });
  router.use("/admin/professionals", professionals);
  router.use("/professional", authMiddleware, requireRole("professional"));
  if (env.workspace) router.use("/professional/workspace", workspace);
  router.use("/professional", patients);
  if (env.templates) {
    router.use("/admin/templates", templates("global"));
    router.use("/professional/templates", templates("private"));
  }
  if (env.portal) router.use("/patient", authMiddleware, requireRole("patient"), portal);
} else {
  router.get("/auth/session", (req, res) => res.json({ features: features(), user: null }));
  router.use(authRoutes);
}
router.use(availabilityRoutes);
router.use(appointmentRoutes);
router.use(contentRoutes);
router.use(integrationsRoutes);
router.use(createClinicalRoutes());

export { router };
