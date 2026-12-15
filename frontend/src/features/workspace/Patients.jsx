import { useState } from "react";
import { Link, NavLink, useParams, useSearchParams } from "react-router-dom";
import { ArrowRight, CalendarPlus, FilePlus2, LockKeyhole, Plus, Search } from "lucide-react";
import { EmptyState, Notice } from "../../ui/DesignSystem";
import { useAuth } from "../../context/AuthContext";
import { api, useRequest } from "../platform/shared";
import { PatientForm, SharePatient } from "../platform/Patients";
import { AppointmentList } from "./Agenda";
import { age, dateLabel, isPending, ordered, root } from "./records";
import { ProgressEditor, storeProgress } from "./Progress";
import { ActionLink, Avatar, Back, Button, SectionHeading, useWorkspace } from "./shared";
import { Timeline } from "./Timeline";

const patientRoot = root + "/pacientes";
const tabs = [
  ["", "Visão geral"], ["timeline", "Linha do tempo"], ["prontuario", "Prontuário"],
  ["consultas", "Consultas"], ["documentos", "Documentos"], ["plano", "Plano terapêutico"],
  ["cadastro", "Cadastro"], ["portal", "Acesso ao portal"]
];

export function PatientList({ records = false }) {
  const { data, open } = useWorkspace();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const matching = [...data.patients].filter((person) =>
    (person.name + " " + person.social).toLocaleLowerCase("pt-BR").includes(query.trim().toLocaleLowerCase("pt-BR")) &&
    (status === "all" || person.archived === (status === "archived"))
  ).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  return (
    <div className="stack">
      <header className="v4-page-heading spread">
        <div><h1>{records ? "Prontuários" : "Pacientes"}</h1><p className="muted">{records ? "Acesse registros clínicos e evoluções." : "Acesse a ficha e a trajetória de acompanhamento."}</p></div>
        {!records && <Button primary onClick={() => open("patient")}><Plus aria-hidden="true" />Novo paciente</Button>}
      </header>
      <section className="panel stack">
        <div className="v4-form-grid">
          <label>Nome do paciente<span className="v4-search"><Search aria-hidden="true" /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} /></span></label>
          <label>Situação<select value={status} onChange={(event) => setStatus(event.target.value)}><option value="all">Todos</option><option value="active">Ativos</option><option value="archived">Arquivados</option></select></label>
        </div>
        {matching.length ? matching.map((patient, index) => (
          <Link className="v4-index-row" key={patient.id} to={patientRoot + "/" + patient.id + (records ? "/prontuario" : "")}>
            <div className="v4-person"><Avatar name={patient.social || patient.name} tone={index} /><span><strong>{patient.social || patient.name}</strong><small>{age(patient.birth)} anos · {patient.email}</small></span></div>
            <span className="badge">{patient.status}</span>
            <ArrowRight aria-hidden="true" />
          </Link>
        )) : <EmptyState title="Nenhum paciente encontrado." />}
      </section>
    </div>
  );
}

function ProgressList({ patient, records, base }) {
  const { open } = useWorkspace();
  const [search, setSearch] = useSearchParams();
  const record = records.find(({ id }) => id === search.get("registro"));
  return (
    <section className="panel stack">
      <SectionHeading title="Prontuário">
        {!patient.archived && <Button primary onClick={() => open("standalone", { patient })}><Plus aria-hidden="true" />Evolução avulsa</Button>}
      </SectionHeading>
      {record && !record.finalized && !patient.archived && !record.appointmentId &&
        <StandaloneDraft key={record.id} record={record} finish={() => setSearch({})} />}
      {records.length ? records.map((item) => (
        <div className="v4-index-row" key={item.id}>
          <div><strong>{item.context || item.template}</strong><small>{dateLabel(item.date)} · {item.author}</small></div>
          <span className="badge v4-tag" data-tone={item.finalized ? "green" : "amber"}>{item.finalized ? "Finalizada" : "Rascunho"}</span>
          {item.finalized || patient.archived
            ? <Button onClick={() => open("viewProgress", { record: item })}>Visualizar evolução</Button>
            : <ActionLink to={item.appointmentId ? root + "/atendimento/" + item.appointmentId : base + "/prontuario?registro=" + item.id}>Revisar rascunho</ActionLink>}
        </div>
      )) : <EmptyState title="Nenhuma evolução registrada." />}
    </section>
  );
}

export function StandaloneDraft({ record, finish }) {
  const { save, error } = useWorkspace();
  const [draft, setDraft] = useState(record);
  return (
    <div className="stack">
      <Notice>{error}</Notice>
      <ProgressEditor record={draft} change={setDraft} saveRecord={async (finalized) => {
        const saved = await storeProgress(save, draft, finalized);
        if (saved) finish();
        return saved;
      }} />
    </div>
  );
}

function Overview({ patient, visits, records, base }) {
  const next = ordered(visits.filter((visit) => ["scheduled", "confirmed", "waiting", "inSession"].includes(visit.status)))[0];
  const latest = records.find(({ finalized }) => finalized);
  const { open } = useWorkspace();
  return (
    <div className="v4-overview">
      <section className="panel stack">
        <SectionHeading title="Próxima consulta" />
        <AppointmentList items={next ? [next] : []} showDate />
      </section>
      <section className="panel stack">
        <SectionHeading title="Última evolução" />
        {latest ? (
          <>
            <p>{dateLabel(latest.date)} · {latest.context || latest.template}</p>
            <div><Button onClick={() => open("viewProgress", { record: latest })}>Visualizar evolução</Button></div>
          </>
        ) : <p className="muted">Nenhuma evolução finalizada.</p>}
        <Link to={base + "/timeline"}>Consultar linha do tempo</Link>
      </section>
      <section className="panel stack">
        <SectionHeading title="Acompanhamento" />
        <dl className="v4-description">
          <dt>Desde</dt><dd>{dateLabel(patient.since)}</dd>
          <dt>Faltas</dt><dd>{visits.filter(({ status }) => status === "noShow").length}</dd>
          <dt>Cancelamentos</dt><dd>{visits.filter(({ status }) => status === "cancelled").length}</dd>
        </dl>
      </section>
    </div>
  );
}

function Documents({ patient, documents }) {
  const { open } = useWorkspace();
  return (
    <section className="panel stack">
      <SectionHeading title="Documentos">
        {!patient.archived && <Button onClick={() => open("document", { patientId: patient.id })}><FilePlus2 aria-hidden="true" />Novo documento</Button>}
      </SectionHeading>
      {documents.length ? documents.map((document) => (
        <div className="v4-index-row" key={document.id}>
          <div><strong>{document.title} · v{document.version}</strong><small>{dateLabel(document.date)}</small></div>
          <span className="badge">{document.status}</span>
          <Button onClick={() => open("viewDocument", { document })}>Visualizar documento</Button>
        </div>
      )) : <EmptyState title="Nenhum documento registrado." />}
    </section>
  );
}

function Plans({ patient }) {
  const { data, open } = useWorkspace();
  const plans = ordered(data.plans.filter(({ patientId }) => patientId === patient.id)).reverse();
  return (
    <section className="panel stack">
      <SectionHeading title="Plano terapêutico">
        {!patient.archived && <Button onClick={() => open("plan", { patient, prior: plans[0] })}>{plans.length ? "Revisar plano" : "Novo plano"}</Button>}
      </SectionHeading>
      {plans.length ? plans.map((plan, index) => (
        <article key={plan.id} className="v4-addendum stack">
          <p><span className="badge">{index ? "Versão anterior" : "Plano vigente"}</span> <small>{dateLabel(plan.date)}</small></p>
          <div><strong>Objetivos</strong><p>{plan.goals}</p></div>
          <div><strong>Próximos passos</strong><p>{plan.next}</p></div>
        </article>
      )) : <EmptyState title="Nenhum plano registrado." />}
    </section>
  );
}

function Registration({ patient }) {
  const { save, open, error, busy } = useWorkspace();
  const [updated, setUpdated] = useState(false);
  const url = "/professional/patients/" + patient.id;
  const registration = useRequest(url);
  const unlinked = useRequest(patient.archived ? null : "/professional/unlinked");
  const records = [
    ...(unlinked.data?.appointments || []).map((item) => ({
      kind: "appointment", ref: item.id, label: item.name + " · " + item.email + " · " + dateLabel(item.date)
    })),
    ...(unlinked.data?.cases || []).map((item) => ({ kind: "case", ref: item.id, label: item.label }))
  ];
  return (
    <section className="stack">
      {registration.feedback}
      <Notice>{error}</Notice>
      <Notice type="success">{updated && "Cadastro atualizado."}</Notice>
      {registration.data && <PatientForm key={patient.id} patient={registration.data.patient}
        account={registration.data.account} busy={busy}
        onSave={async (values) => setUpdated(Boolean(await save({ url, method: "PUT", body: values })))} />}
      {patient.primary && !patient.archived && <SharePatient url={url} />}
      {records.length > 0 && (
        <details className="panel v4-details">
          <summary>Vincular consultas e laudos anteriores</summary>
          {unlinked.feedback}
          {records.map(({ kind, ref, label }) => (
            <div className="clinic-row" key={kind + ref}>
              <span>{label}</span>
              <Button disabled={busy} onClick={async () => {
                if (window.confirm("Confirma vincular “" + label + "” ao cadastro de " + patient.name + "?") &&
                    await save({ url: url + "/link", body: { kind, ref, confirmed: true } })) {
                  await unlinked.refresh();
                }
              }}>Vincular</Button>
            </div>
          ))}
        </details>
      )}
      {patient.archived && (
        <div><Button disabled={busy} onClick={async () => {
          if (window.confirm("Restaurar o acompanhamento deste paciente?") &&
              await save({ url: url + "/access", body: { action: "restore", confirmed: true } })) {
            await registration.refresh();
          }
        }}>Restaurar acompanhamento</Button></div>
      )}
      {!patient.archived && <div><Button onClick={() => open("archive", { patient })}>Arquivar acompanhamento</Button></div>}
    </section>
  );
}

function Portal({ patient }) {
  const { features } = useAuth();
  const url = "/professional/patients/" + patient.id;
  const { data, feedback, run, refresh, busy } = useRequest(features.portal && patient.primary ? url : null);
  const account = data?.account;
  const action = account === "active" ? "disable" : account ? "enable" : "invite";
  const label = { disable: "Suspender acesso", enable: "Reativar acesso", invite: "Enviar convite" }[action];
  return (
    <section className="panel stack">
      <SectionHeading title="Acesso ao portal">
        {data && <span className="badge">{account === "active" ? "Ativo" : account ? "Suspenso" : "Sem conta ativa"}</span>}
      </SectionHeading>
      {feedback}
      {!features.portal && <p>O portal do paciente está desativado.</p>}
      {features.portal && !patient.primary && <p>O profissional responsável pelo cadastro gerencia o acesso ao portal.</p>}
      {data?.patient.portalAvailable && !patient.archived && (
        <div><Button disabled={busy} onClick={() => {
          if (!window.confirm(label + " para " + patient.name + "? Confira a identidade e o e-mail cadastrado.")) return;
          run(async () => {
            await api(url + "/access", { action, confirmed: true });
            await refresh();
          }, action === "invite" ? "Convite enviado." : "Acesso atualizado.");
        }}>{label}</Button></div>
      )}
    </section>
  );
}

export function PatientProfile() {
  const { patientId, tab = "" } = useParams();
  const { data, open } = useWorkspace();
  const patient = data.patients.find(({ id }) => id === patientId);
  if (!patient) return <><Back to={patientRoot}>Pacientes</Back><EmptyState title="Paciente não encontrado." /></>;
  const base = patientRoot + "/" + patient.id;
  const visits = data.appointments.filter((visit) => visit.patientId === patient.id);
  const records = ordered(data.progress.filter((record) => record.patientId === patient.id)).reverse();
  const documents = ordered(data.documents.filter((document) => document.patientId === patient.id)).reverse();
  const pending = visits.filter((visit) => isPending(data, visit)).length + records.filter((record) => !record.appointmentId && !record.finalized).length;
  return (
    <div className="stack">
      <div><Back to={patientRoot}>Pacientes</Back></div>
      <header className="panel stack">
        <div className="spread">
          <div className="v4-person v4-profile">
            <Avatar name={patient.social || patient.name} />
            <div><h1>{patient.social || patient.name}</h1><p className="muted">{age(patient.birth)} anos · Desde {dateLabel(patient.since)}</p></div>
          </div>
          <span className="badge">{patient.archived && <LockKeyhole aria-hidden="true" />}{patient.status}</span>
          {!patient.archived && <Button primary onClick={() => open("appointment", { patientId: patient.id })}><CalendarPlus aria-hidden="true" />Agendar consulta</Button>}
        </div>
        <div className="v4-profile-summary">
          <span><strong>{visits.filter(({ status }) => status === "completed").length}</strong> Consultas realizadas</span>
          <span><strong>{records.filter(({ finalized }) => finalized).length}</strong> Evoluções finalizadas</span>
          <span><strong>{documents.length}</strong> Documentos</span>
          <span><strong>{pending}</strong> Pendências</span>
        </div>
      </header>
      <nav className="v4-profile-tabs" aria-label="Ficha do paciente">
        {tabs.map(([slug, label]) => <NavLink end key={slug} to={slug ? base + "/" + slug : base}>{label}</NavLink>)}
      </nav>
      {tab === "timeline" ? <Timeline patient={patient} />
        : tab === "prontuario" ? <ProgressList patient={patient} records={records} base={base} />
          : tab === "consultas" ? <section className="panel stack"><SectionHeading title="Consultas" /><AppointmentList items={visits} showDate /></section>
            : tab === "documentos" ? <Documents patient={patient} documents={documents} />
              : tab === "plano" ? <Plans patient={patient} />
                : tab === "cadastro" ? <Registration patient={patient} />
                  : tab === "portal" ? <Portal patient={patient} />
                    : <Overview patient={patient} visits={visits} records={records} base={base} />}
    </div>
  );
}
