import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { EmptyState } from "../../ui/DesignSystem";
import { useRequest, api, Button, br, statuses, Consultations, download } from "./shared";

const base = "/professional/patients",
  route = "/profissional/pacientes";
const inputs = [
  ["name", "Nome completo"],
  ["socialName", "Nome social"],
  ["birth", "Nascimento", "date"],
  ["cpf", "CPF"],
  ["education", "Escolaridade"],
  ["phone", "Telefone", "tel"],
  ["email", "E-mail", "email"],
  ["address", "Endereço"],
  ["start", "Início do acompanhamento", "date"],
  ["end", "Fim do acompanhamento", "date"]
];
export function PatientForm({ patient = {}, account, onSave, busy }) {
  return (
    <form
      className="panel stack"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(Object.fromEntries(new FormData(e.currentTarget)));
      }}
    >
      <h2>{patient.id ? "Dados do paciente" : "Novo paciente"}</h2>
      <div className="clinic-grid">
        {inputs.map(([key, label, type = "text"]) => (
          <label key={key}>
            {label}
            {["name", "birth"].includes(key) ? " *" : ""}
            <input
              type={type}
              defaultValue={patient[key]}
              required={["name", "birth"].includes(key)}
              name={key}
              minLength={key === "name" ? 3 : undefined}
              readOnly={
                patient.archived ||
                (patient.primary === false && !["start", "end"].includes(key)) ||
                (!!account && ["birth", "email"].includes(key))
              }
            />
          </label>
        ))}
        <label>
          Situação
          <select name="status" defaultValue={patient.status} disabled={patient.archived}>
            {["active", "paused", "closed"].map((k) => (
              <option value={k} key={k}>
                {statuses[k]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div>
        <Button primary disabled={busy || patient.archived} type="submit">
          Salvar cadastro
        </Button>
      </div>
    </form>
  );
}
function Directory() {
  const { data, feedback, run, busy } = useRequest(base),
    [query, search] = useState(""),
    [adding, add] = useState(false),
    [archived, show] = useState(false),
    navigate = useNavigate();
  const matches = data?.filter(
    (p) =>
      archived === p.archived &&
      (p.name + " " + p.socialName).toLowerCase().includes(query.trim().toLowerCase())
  );
  return (
    <>
      <div className="spread">
        <h1>Pacientes</h1>
        <Button primary onClick={() => add(!adding)}>
          {adding ? "Voltar" : "Novo paciente"}
        </Button>
      </div>
      {feedback}
      {adding ? (
        <PatientForm
          busy={busy}
          onSave={(body) => run(async () => navigate(route + "/" + (await api(base, body)).id))}
        />
      ) : (
        <section className="panel stack">
          <div className="admin-form">
            <label>
              Buscar por nome
              <input type="search" value={query} onChange={(e) => search(e.target.value)} />
            </label>
            <label className="checkbox-row">
              <input type="checkbox" checked={archived} onChange={(e) => show(e.target.checked)} />
              Arquivados
            </label>
          </div>
          {matches?.map((p) => (
            <Link className="clinic-row" key={p.id} to={route + "/" + p.id}>
              <div>
                <strong>{p.socialName || p.name}</strong>
                <p>Nascimento · {br(p.birth)}</p>
              </div>
              <span className="badge">{statuses[p.status]}</span>
              <span className="btn btn-text">Abrir ficha →</span>
            </Link>
          ))}
          {matches?.length === 0 && <EmptyState title="Nenhum paciente encontrado." />}
        </section>
      )}
    </>
  );
}
const eventNames = {
  invited: "Convite gerado",
  patient_created: "Cadastro criado",
  patient_updated: "Cadastro atualizado",
  professional_linked: "Autorização registrada e profissional vinculado",
  professional_link_received: "Vínculo profissional autorizado",
  activated: "Conta ativada",
  archive: "Acompanhamento arquivado",
  restore: "Acompanhamento restaurado",
  enable: "Acesso reativado",
  disable: "Acesso suspenso",
  case_linked: "Caso vinculado",
  appointment_linked: "Consulta vinculada",
  create: "Laudo iniciado",
  edit: "Rascunho salvo",
  finalize: "PDF finalizado",
  revise: "Nova versão",
  signature_reviewed: "Assinatura conferida",
  receipt_reviewed: "Entrega registrada",
  released: "Acesso liberado",
  revoked: "Acesso revogado",
  portal_download: "Paciente baixou o laudo",
  download_original: "Original baixado",
  download_assinado: "Assinado baixado",
  download_recibo: "Comprovante baixado",
  preview: "Prévia gerada",
  ...statuses
};
export function SharePatient({ url }) {
  const [opened, setOpened] = useState(false);
  const endpoint = url + "/professionals";
  const { data, busy, feedback, refresh, run } = useRequest(opened ? endpoint : null);
  return (
    <details className="panel" onToggle={(event) => setOpened(event.currentTarget.open)}>
      <summary>Vincular outro psicólogo</summary>
      <p>O profissional terá acesso ao cadastro e poderá registrar seu próprio acompanhamento.</p>
      {feedback}
      {data &&
        (data.length ? (
          <form
            className="stack"
            onSubmit={(event) => {
              event.preventDefault();
              const form = event.currentTarget;
              const fields = new FormData(form);
              run(async () => {
                await api(endpoint, {
                  professionalId: Number(fields.get("professionalId")),
                  confirmed: fields.has("confirmed")
                });
                form.reset();
                await refresh();
              }, "Psicólogo vinculado.");
            }}
          >
            <label>
              Profissional
              <select name="professionalId" defaultValue="" required>
                <option value="" disabled>
                  Selecione um profissional
                </option>
                {data.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · CRP {p.crp}
                  </option>
                ))}
              </select>
            </label>
            <label className="checkbox-row">
              <input name="confirmed" type="checkbox" required />
              Confirmei que o paciente autorizou este vínculo.
            </label>
            <div>
              <Button primary type="submit" disabled={busy}>
                Vincular psicólogo
              </Button>
            </div>
          </form>
        ) : (
          <p>Nenhum profissional disponível para vínculo.</p>
        ))}
    </details>
  );
}

const localEventTime = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  dateStyle: "short",
  timeStyle: "short"
});

function Record({ id }) {
  const { features } = useAuth(),
    navigate = useNavigate();
  const [params] = useSearchParams();
  const url = base + "/" + id;
  const { data, feedback, refresh, run, busy } = useRequest(url),
    [tab, set] = useState(params.get("aba") === "Laudos" && features.clinical ? "Laudos" : "Visão geral"),
    [date, pick] = useState("");
  const models = useRequest(features.templates ? "/professional/templates" : null),
    slots = useRequest(date ? "/professional/slots?date=" + date : null),
    orphans = useRequest("/professional/unlinked");
  if (!data) return feedback;
  const { patient: p, account, appointments, cases, events } = data;
  const name = p.socialName || p.name;
  const access = (action, label) => (
    <Button
      disabled={busy}
      onClick={() =>
        window.confirm(
          label +
            " para " +
            name +
            " (" +
            (p.email || br(p.birth)) +
            ")?" +
            (action === "archive"
              ? " Se for o último acompanhamento ativo, o acesso ao portal será suspenso."
              : " Confirme a identidade e os dados de contato.")
        ) &&
        run(
          async () => {
            await api(url + "/access", { action, confirmed: true });
            await refresh();
          },
          action === "invite" ? "Convite enviado. O link vale por 30 minutos." : "Acesso atualizado."
        )
      }
    >
      {label}
    </Button>
  );
  const link = (kind, r, label) => (
    <div key={r.id} className="clinic-row">
      <span>{label}</span>
      <Button
        disabled={busy}
        onClick={() =>
          window.confirm(
            "Conferi os dados de " +
              name +
              ", nascido em " +
              br(p.birth) +
              ". Vincular definitivamente " +
              label +
              "?"
          ) &&
          run(async () => {
            await api(url + "/link", { kind, ref: r.id, confirmed: true });
            await refresh();
            await orphans.refresh();
          }, "Vínculo registrado.")
        }
      >
        Vincular
      </Button>
    </div>
  );
  return (
    <>
      <Link to={route}>← Pacientes</Link>
      <h1>{name}</h1>
      <p>
        {br(p.birth)} · {p.archived ? "Arquivado" : statuses[p.status]}
      </p>
      <div className="actions">
        {[
          "Visão geral",
          "Consultas",
          ...(features.clinical ? ["Laudos", "Documentos"] : []),
          "Histórico"
        ].map((t) => (
          <Button key={t} primary={tab === t} aria-pressed={tab === t} onClick={() => set(t)}>
            {t}
          </Button>
        ))}
      </div>
      {feedback}
      {tab === "Visão geral" && (
        <>
          <section className="panel stack">
            <h2>Acesso e acompanhamento</h2>
            <p>
              {appointments.length} consultas ·{" "}
              {cases.filter((c, i) => cases.findIndex((v) => v.id === c.id) === i).length} laudos
            </p>
            <div className="actions">
              {p.primary &&
                features.portal &&
                p.portalAvailable &&
                (account === "active"
                  ? access("disable", "Suspender acesso")
                  : account
                    ? access("enable", "Reativar acesso")
                    : access("invite", "Conferir e enviar convite"))}
              {p.archived
                ? access("restore", "Restaurar acompanhamento")
                : access("archive", "Arquivar acompanhamento")}
            </div>
            {p.primary && features.portal && !account && p.portalAvailable && (
              <p>
                O portal exige e-mail individual e idade mínima de 18 anos. Um novo convite invalida o
                anterior.
              </p>
            )}
          </section>
          <PatientForm
            patient={p}
            account={account}
            busy={busy}
            onSave={(body) =>
              run(async () => {
                await api(url, body, "PUT");
                await refresh();
              }, "Cadastro atualizado.")
            }
          />
          {p.primary && !p.archived && <SharePatient url={url} />}
          {!p.archived && (
            <details className="panel">
              <summary>Vincular consultas e casos sem paciente</summary>
              {orphans.feedback}
              {orphans.data?.appointments.map((a) =>
                link("appointment", a, a.name + " · " + a.email + " · " + br(a.date) + " " + a.time)
              )}
              {orphans.data?.cases.map((c) => link("case", c, c.label + " · " + c.id))}
              {!orphans.data?.cases.length && !orphans.data?.appointments.length && (
                <p>Sem vínculos pendentes.</p>
              )}
            </details>
          )}
        </>
      )}
      {tab === "Consultas" && (
        <>
          {!p.archived && (
            <form
              className="panel stack"
              onSubmit={(e) => {
                e.preventDefault();
                const payload = Object.fromEntries(new FormData(e.currentTarget));
                run(async () => {
                  await api(url + "/appointments", payload);
                  await refresh();
                  pick("");
                }, "Consulta agendada.");
              }}
            >
              <h2>Agendar consulta</h2>
              <p>Confira o telefone e o e-mail para as notificações de agendamento.</p>
              <div className="admin-form">
                <label>
                  Data
                  <input
                    type="date"
                    name="date"
                    required
                    value={date}
                    onChange={(e) => pick(e.target.value)}
                  />
                </label>
                <label>
                  Horário
                  <select required name="startTime">
                    <option value="">Selecione</option>
                    {slots.data?.map((a) => (
                      <option key={a.startTime}>{a.startTime}</option>
                    ))}
                  </select>
                </label>
                <Button primary type="submit" disabled={busy || !slots.data?.length}>
                  Agendar
                </Button>
              </div>
              {slots.feedback}
              {slots.data?.length === 0 && (
                <p>Sem horários disponíveis. Confira a disponibilidade na agenda.</p>
              )}
            </form>
          )}
          <Consultations items={appointments} title="Todas as consultas" />
        </>
      )}
      {tab === "Laudos" && (
        <>
          {!p.archived && (
            <form
              className="panel stack"
              onSubmit={(e) => {
                e.preventDefault();
                const { label, templateId, appointmentId } = Object.fromEntries(
                  new FormData(e.currentTarget)
                );
                const template = models.data?.find((m) => m.id === templateId);
                run(async () => {
                  const r = await api("/professional/cases", {
                    label,
                    patientId: id,
                    templateId: templateId || null,
                    templateVersion: template?.version,
                    appointmentId: appointmentId || null,
                    city: "",
                    identification: "",
                    demand: "",
                    procedure: "",
                    analysis: "",
                    conclusion: "",
                    references: ""
                  });
                  navigate("/profissional?case=" + r.id);
                });
              }}
            >
              <h2>Novo laudo</h2>
              {models.feedback}
              <div className="clinic-grid">
                <label>
                  Referência interna
                  <input
                    name="label"
                    minLength={2}
                    maxLength={100}
                    required
                    placeholder="Evite o nome completo"
                  />
                </label>
                {features.templates && (
                  <label>
                    Modelo
                    <select name="templateId">
                      <option value="">Em branco</option>
                      {models.data?.map((m) => (
                        <option value={m.id} key={m.id}>
                          {m.name} · v{m.version}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <label>
                  Consulta vinculada
                  <select name="appointmentId" defaultValue={params.get("consulta") || ""}>
                    <option value="">Sem consulta</option>
                    {appointments.map((a) => (
                      <option key={a.id} value={a.id}>
                        {br(a.date)} · {a.startTime}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div>
                <Button primary type="submit" disabled={busy}>
                  Criar rascunho
                </Button>
              </div>
            </form>
          )}
          <section className="panel stack">
            <h2>Laudos do paciente</h2>
            {!cases.length && <EmptyState title="Nenhum laudo criado." />}
            {cases
              .filter((c, i) => cases.findIndex((v) => v.id === c.id) === i)
              .map((c) => (
                <Link className="clinic-row" key={c.id} to={"/profissional?case=" + c.id}>
                  <strong>
                    {c.label} · v{c.version}
                  </strong>
                  <span>{statuses[c.status]} →</span>
                </Link>
              ))}
          </section>
        </>
      )}
      {tab === "Documentos" && (
        <section className="panel stack">
          <h2>Arquivos por versão</h2>
          {!cases.some((c) => c.status !== "draft") && <EmptyState title="Nenhum arquivo gerado." />}
          {cases
            .filter((c) => c.status !== "draft")
            .map((c) => (
              <div key={c.id + c.version} className="clinic-row">
                <strong>
                  {c.label} · v{c.version} {c.released ? " · Liberado" : ""}
                </strong>
                <div className="actions">
                  {[
                    "original",
                    ...(c.status !== "ready" ? ["assinado"] : []),
                    ...(c.status === "delivered" ? ["recibo"] : [])
                  ].map((k) => (
                    <Button
                      key={k}
                      onClick={() =>
                        run(() =>
                          download("/professional/cases/" + c.id + "/" + c.version + "/pdf/" + k, k + ".pdf")
                        )
                      }
                    >
                      {k}
                    </Button>
                  ))}
                </div>
              </div>
            ))}
        </section>
      )}
      {tab === "Histórico" && (
        <section className="panel stack">
          <h2>Histórico do paciente</h2>
          {events.map((e, i) =>
            e.action === "appointment" ? (
              <div key={"appointment-" + e.ref} className="clinic-row">
                <div>
                  <strong>Consulta · {statuses[e.status]}</strong>
                  {e.linkedAt && <p>Vinculada em {localEventTime.format(new Date(e.linkedAt))}</p>}
                </div>
                <time dateTime={e.date + "T" + e.startTime}>
                  {br(e.date)} · {e.startTime}
                </time>
              </div>
            ) : (
              <div key={i} className="clinic-row">
                <div>
                  <strong>{eventNames[e.action] || e.action}</strong>
                  {e.action !== "professional_linked" && e.ref && <p>{e.ref}</p>}
                </div>
                <time dateTime={e.at}>{localEventTime.format(new Date(e.at))}</time>
              </div>
            )
          )}
        </section>
      )}
    </>
  );
}
export default function Patients({ id }) {
  return id ? <Record id={id} /> : <Directory />;
}
