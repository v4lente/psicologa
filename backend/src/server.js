import { app } from "./app.js";
import { runAutoMigrations } from "./bootstrap/autoMigrate.js";
import { ensureBookingSchema } from "./bootstrap/bookingSchema.js";
import { markBootstrapAttempt, markBootstrapError, markBootstrapReady } from "./bootstrap/runtimeState.js";
import { db, pingDatabase } from "./config/db.js";
import { env } from "./config/env.js";
import { ensureAdminUser } from "./modules/auth/auth.service.js";

const BOOTSTRAP_RETRY_DELAY_MS = 8000;
const BOOTSTRAP_MAX_ATTEMPTS = 25;

async function bootstrapDependencies() {
  for (let attempt = 1; attempt <= BOOTSTRAP_MAX_ATTEMPTS; attempt += 1) {
    markBootstrapAttempt();
    try {
      await runAutoMigrations();
      await pingDatabase();
      const [platform] = await db.execute(
        "SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='platform_accounts'"
      );
      if (Boolean(platform.length) !== env.platform)
        throw Error("Confira PLATFORM_V3 e a migração do banco antes de ativar a API.");
      await ensureBookingSchema(db, { platform: env.platform, verifyOnly: true });
      if (env.platform) {
        await db.query("SELECT owner_id,patient_id FROM appointments LIMIT 0");
        await db.query("SELECT template_id,template_version FROM clinical_report_versions LIMIT 0");
        if (env.workspace) {
          await db.query(`SELECT a.clinical_modality,a.return_for FROM appointments a
            LEFT JOIN clinical_sessions s ON s.appointment_id=a.id
            LEFT JOIN session_notes n ON n.appointment_id=s.appointment_id
            LEFT JOIN clinical_progress p ON p.appointment_id=a.id
            LEFT JOIN clinical_progress_addenda d ON d.progress_id=p.id
            LEFT JOIN treatment_plans t ON t.patient_id=a.patient_id
            LEFT JOIN clinical_milestones m ON m.patient_id=a.patient_id
            LEFT JOIN progress_templates pt ON pt.owner_id=a.owner_id
            LEFT JOIN clinical_attachments ca ON ca.patient_id=a.patient_id LIMIT 0`);
        }
        const [[pendingCare]] = await db.query(
          `SELECT 1 FROM patients WHERE primary_owner_id IS NULL
           UNION ALL SELECT 1 FROM patient_professionals WHERE care IS NULL OR archived IS NULL LIMIT 1`
        );
        if (pendingCare) throw Error("Conclua a migração de acompanhamentos antes de iniciar a V3.");
        const [[owner]] = await db.execute(
          "SELECT 1 FROM users u JOIN clinical_profiles c ON u.id=c.owner_id JOIN platform_accounts a ON a.user_id=u.id WHERE u.email=? AND a.active=1 AND u.role='admin'",
          [env.adminEmail]
        );
        if (!owner) throw Error("Administrador da agenda pública não provisionado.");
      } else await ensureAdminUser();
      markBootstrapReady();
      console.log("Bootstrap de dependencias concluido.");
      return;
    } catch (error) {
      markBootstrapError(error);
      console.error(
        `Bootstrap falhou (tentativa ${attempt}/${BOOTSTRAP_MAX_ATTEMPTS}):`,
        error?.message || error
      );

      if (attempt < BOOTSTRAP_MAX_ATTEMPTS) {
        await new Promise((resolve) => setTimeout(resolve, BOOTSTRAP_RETRY_DELAY_MS));
      }
    }
  }

  console.error(
    "Bootstrap nao concluiu apos todas as tentativas. API segue ativa para diagnostico em /api/health."
  );
}

app.listen(env.port, () => {
  console.log(`API ativa na porta ${env.port}`);
});

bootstrapDependencies().catch((error) => {
  markBootstrapError(error);
  console.error("Erro inesperado no bootstrap em background:", error);
});
