import { lazy } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { EmptyState } from "../../ui/DesignSystem";
import { FileText } from "lucide-react";
import { ProfessionalLayout } from "../workspace/ProfessionalLayout";
import { ModelNavigation } from "../workspace/ModelNavigation";
import { api, useRequest, Button, Consultations, download, br } from "./shared";
import Patients from "./Patients";
import "./platform.css";
const Templates = lazy(() => import("./Templates"));
function Team() {
  const url = "/admin/professionals";
  const { data, run, refresh, feedback, busy } = useRequest(url);
  return (
    <>
      <h1>Equipe clínica</h1>
      {feedback}
      <form
        className="panel stack"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const payload = Object.fromEntries(new FormData(form));
          run(async () => {
            try {
              await api(url, { ...payload, verified: true });
              form.reset();
            } finally {
              await refresh();
            }
          }, "Convite enviado.");
        }}
      >
        <h2>Convidar psicólogo</h2>
        <div className="clinic-grid">
          <label>
            Nome
            <input name="name" required />
          </label>
          <label>
            CRP
            <input name="crp" placeholder="00/00000" required pattern="[0-9]{2}/[0-9]{3,10}" />
          </label>
          <label>
            E-mail
            <input name="email" type="email" required />
          </label>
        </div>
        <label className="checkbox-row">
          <input type="checkbox" required />
          Conferi a identidade, o registro profissional e o e-mail.
        </label>
        <div>
          <Button primary type="submit" disabled={busy}>
            Enviar convite
          </Button>
        </div>
      </form>
      <section className="panel stack">
        <h2>Profissionais</h2>
        {data?.map((p) => {
          const action = !p.enrolled ? "invite" : p.active ? "disable" : "enable",
            label = !p.enrolled ? "Reenviar convite" : p.active ? "Suspender" : "Reativar";
          return (
            <div className="clinic-row" key={p.id}>
              <div>
                <strong>
                  {p.name} · {p.crp}
                </strong>
                <p>{p.email}</p>
              </div>
              <span className="badge">{p.active ? "Ativo" : p.enrolled ? "Suspenso" : "Pendente"}</span>
              {!p.admin && (
                <Button
                  disabled={busy}
                  onClick={() =>
                    window.confirm(label + " para " + p.name + "?") &&
                    run(async () => {
                      await api(url + "/" + p.id + "/" + action, {});
                      await refresh();
                    }, "Acesso atualizado.")
                  }
                >
                  {label}
                </Button>
              )}
            </div>
          );
        })}
      </section>
    </>
  );
}
function Account({ patient }) {
  const { user, logout } = useAuth(),
    { feedback, busy, run } = useRequest();
  return (
    <>
      <h1>{patient ? "Meu perfil" : "Minha conta"}</h1>
      {feedback}
      <form
        className="panel stack"
        onSubmit={(e) => {
          e.preventDefault();
          const body = Object.fromEntries(new FormData(e.currentTarget));
          run(async () => {
            await api("/auth/password", body);
            await logout();
          });
        }}
      >
        <h2>{user.email}</h2>
        <p>Ao trocar a senha, todas as suas sessões serão encerradas.</p>
        <div className="clinic-grid">
          <label>
            Senha atual
            <input type="password" name="current" autoComplete="current-password" required />
          </label>
          <label>
            Nova senha (12 a 72 caracteres)
            <input
              type="password"
              name="password"
              minLength={12}
              maxLength={72}
              autoComplete="new-password"
              required
            />
          </label>
          <label>
            Código do autenticador
            <input name="code" inputMode="numeric" autoComplete="one-time-code" required pattern="[0-9]{6}" />
          </label>
        </div>
        <div>
          <Button primary type="submit" disabled={busy}>
            Alterar senha
          </Button>
        </div>
      </form>
    </>
  );
}
function Portal({ path }) {
  const { data, run, feedback, busy } = useRequest("/patient");
  if (!data) return feedback;
  const now = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Sao_Paulo",
    dateStyle: "short",
    timeStyle: "short"
  }).format(new Date());
  const future = (a) => ["scheduled", "confirmed"].includes(a.status) && a.date + " " + a.endTime >= now;
  const next = data.appointments.filter(future).reverse();
  const home = path === "/paciente",
    agenda = path.endsWith("/consultas");
  return (
    <>
      <h1>{home ? "Olá, " + data.name : agenda ? "Minhas consultas" : "Meus laudos"}</h1>
      {feedback}
      {(home || agenda) && (
        <Consultations
          title={home ? "Próxima consulta" : "Próximas consultas"}
          items={home ? next.slice(0, 1) : next}
        />
      )}
      {agenda && (
        <Consultations title="Anteriores e canceladas" items={data.appointments.filter((a) => !future(a))} />
      )}
      {!agenda && (
        <section className="panel stack">
          <h2>Laudos disponíveis</h2>
          {!data.reports.length && <EmptyState icon={FileText} title="Nenhum laudo liberado." />}
          {data.reports.map((r) => (
            <div key={r.id + r.version} className="clinic-row">
              <div>
                <strong>Laudo psicológico · v{r.version}</strong>
                <p>
                  {r.professional} · Liberado em {br(r.released)}
                </p>
              </div>
              <Button
                disabled={busy}
                onClick={() =>
                  run(() =>
                    download("/patient/reports/" + r.id + "/" + r.version, "laudo-v" + r.version + ".pdf")
                  )
                }
              >
                Baixar PDF assinado
              </Button>
            </div>
          ))}
        </section>
      )}
    </>
  );
}
export default function Platform() {
  const { features } = useAuth(),
    path = useLocation().pathname.replace(/\/$/, "");
  if (!features.platform || (path.endsWith("/modelos") && !features.templates))
    return <Navigate to="/" replace />;
  const patient = path.startsWith("/paciente");
  return (
    <ProfessionalLayout>
      <main id="workspace" className="container workspace-body stack clinic" key={path} tabIndex={-1}>
        <p className="overline">
          {patient ? "Área do paciente" : path.startsWith("/admin") ? "Administração" : "Área profissional"}
        </p>
        {path === "/conta" || path.endsWith("/perfil") ? (
          <Account patient={patient} />
        ) : patient ? (
          <Portal path={path} />
        ) : path.endsWith("/equipe") ? (
          <Team />
        ) : path.endsWith("/modelos") ? (
          <><ModelNavigation /><Templates admin={path.startsWith("/admin")} /></>
        ) : (
          <Patients id={path.split("/")[3]} />
        )}
      </main>
    </ProfessionalLayout>
  );
}
