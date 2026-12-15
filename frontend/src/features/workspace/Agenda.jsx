import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowRight, CalendarDays, CalendarPlus, ClipboardList, Clock3, Ellipsis,
  FilePenLine, FileText, MapPin, Plus, Users, Video
} from "lucide-react";
import { EmptyState } from "../../ui/DesignSystem";
import { dateLabel, isPending, ordered, root, today } from "./records";
import {
  ActionLink, Avatar, Button, CalendarGrid, DateNavigation, MeetLink, SectionHeading,
  Status, Switcher, Timer, useWorkspace
} from "./shared";

const agendaUrl = root + "/agenda";
const inSession = (appointment) => root + "/atendimento/" + appointment.id;

export function AppointmentRow({ item, showDate = false, returnTo }) {
  const { data, open, changeAppointment, busy } = useWorkspace();
  const person = data.patients.find(({ id }) => id === item.patientId);
  const name = person?.social || person?.name || item.guest;
  const record = data.progress.find((progress) => progress.appointmentId === item.id);
  const editable = !person?.archived;
  const optional = ["scheduled", "confirmed", "waiting"].includes(item.status) && editable;
  return (
    <div className="v4-appointment">
      <div className="v4-appointment-time"><strong>{item.time}</strong><small>{showDate ? dateLabel(item.date) : item.minutes + " min"}</small></div>
      <div className="v4-person">
        <Avatar name={name} tone={data.patients.indexOf(person) + 1} />
        <div>
          {person ? <Link className="v4-person-name" to={root + "/pacientes/" + person.id}>{name}</Link> : <strong>{name}</strong>}
          <small>{item.mode === "Online" ? <Video aria-hidden="true" /> : item.mode === "Presencial" && <MapPin aria-hidden="true" />}
            {item.mode}{!person && " · Agendado pelo site"}
          </small>
          {item.integrationError && <small>{item.integrationError}</small>}
        </div>
      </div>
      <Status value={item.status} />
      <div className="v4-appointment-actions">
        {editable && item.status === "scheduled" && <Button disabled={busy} onClick={() => changeAppointment(item, "confirmed")}>Confirmar</Button>}
        {editable && item.status === "confirmed" && <Button onClick={() => open("reception", { item })}>Receber paciente</Button>}
        {editable && item.status === "waiting" && <Button primary onClick={() => open("reception", { item })}>Iniciar atendimento</Button>}
        {item.status === "inSession" && <ActionLink primary to={inSession(item)} state={{ returnTo }}>Retomar atendimento</ActionLink>}
        {item.status === "completed" && (editable || record) && <ActionLink to={inSession(item)} state={{ returnTo }}>{record?.finalized ? "Consultar evolução" : "Registrar evolução"}</ActionLink>}
        {editable && ["cancelled", "noShow"].includes(item.status) && <Button onClick={() => open("appointment", { item, patientId: item.patientId })}>Reagendar</Button>}
        {optional && (
          <details className="v4-action-menu">
            <summary aria-label={"Mais ações para " + name}><Ellipsis aria-hidden="true" /></summary>
            <div>
              {item.status !== "waiting" && <Button onClick={() => open("appointment", { item, patientId: item.patientId })}>Reagendar consulta</Button>}
              <Button onClick={() => open("attendanceStatus", { item, status: "noShow" })}>Registrar falta</Button>
              <Button onClick={() => open("attendanceStatus", { item, status: "cancelled" })}>Cancelar consulta</Button>
              {item.mode === "Online" && <MeetLink appointment={item} />}
            </div>
          </details>
        )}
      </div>
    </div>
  );
}

export function AppointmentList({ items, showDate, returnTo }) {
  return items.length
    ? <div className="v4-appointment-list">{ordered(items).map((item) => <AppointmentRow key={item.id} item={item} showDate={showDate} returnTo={returnTo} />)}</div>
    : <EmptyState title="Nenhuma consulta neste período." />;
}

export function Day({ name }) {
  const { data, open } = useWorkspace();
  const [waitingOnly, setWaitingOnly] = useState(false);
  const day = today();
  const appointments = data.appointments.filter((appointment) => appointment.date === day);
  const waiting = appointments.filter(({ status }) => status === "waiting");
  const active = data.appointments.find(({ status }) => status === "inSession");
  const patient = data.patients.find(({ id }) => id === active?.patientId);
  const pending = data.appointments.filter((appointment) =>
    isPending(data, appointment) && !data.patients.find(({ id }) => id === appointment.patientId)?.archived
  );
  const standaloneDrafts = data.progress.filter((record) =>
    !record.appointmentId && !record.finalized && !data.patients.find(({ id }) => id === record.patientId)?.archived
  );
  const unsigned = data.documents.filter(({ status }) => status === "Aguardando assinatura");
  const pendingProgress = pending.length + standaloneDrafts.length;
  const stats = [
    [CalendarDays, appointments.length, "Consultas do dia", "purple", "#consultas-do-dia"],
    [Users, waiting.length, "Aguardando", "green", "#consultas-do-dia"],
    [ClipboardList, pendingProgress + unsigned.length, "Pendências clínicas", "amber", "#pendencias"]
  ];
  return (
    <div className="v4-day stack">
      <header className="v4-page-heading spread">
        <div>
          <p className="v4-date-line"><CalendarDays aria-hidden="true" />{dateLabel(day, { dateStyle: "full" })}</p>
          <h1>Meu dia<span className="v4-title-dot">.</span></h1>
          <p className="muted">Olá, {name}. Acompanhe suas consultas e pendências.</p>
        </div>
        <div className="actions">
          <Button onClick={() => open("patient")}><Plus aria-hidden="true" />Novo paciente</Button>
          <Button primary onClick={() => open("appointment", { date: day })}><CalendarPlus aria-hidden="true" />Novo agendamento</Button>
        </div>
      </header>
      <div className="v4-stats">
        {stats.map(([Icon, count, label, tone, href]) => (
          <a className="panel v4-stat" key={label} href={href}
            onClick={() => { if (href === "#consultas-do-dia") setWaitingOnly(label === "Aguardando"); }}>
            <span className="v4-tile-icon" data-tone={tone}><Icon aria-hidden="true" /></span>
            <span className="v4-stat-copy"><strong>{count}</strong><span>{label}</span></span>
            <ArrowRight aria-hidden="true" className="v4-stat-arrow" />
          </a>
        ))}
      </div>
      {active && patient && (
        <section className="v4-active" aria-labelledby="v4-active-heading">
          <div className="v4-active-copy">
            <p id="v4-active-heading"><span className="v4-live-dot" />Atendimento em andamento</p>
            <div className="v4-active-person">
              <Avatar name={patient.social || patient.name} />
              <div><h2>{patient.social || patient.name}</h2><span>{active.time} · {active.mode}</span></div>
            </div>
          </div>
          <div className="v4-active-actions">
            <Timer start={active.startedAt} />
            <ActionLink to={inSession(active)}>Retomar atendimento <ArrowRight aria-hidden="true" /></ActionLink>
          </div>
        </section>
      )}
      <div className="v4-day-grid">
        <section className="panel v4-list-panel stack" id="consultas-do-dia">
          <SectionHeading title={waitingOnly ? "Pacientes aguardando" : "Consultas de hoje"}>
            <Link className="btn btn-text" to={agendaUrl}>Ver agenda <ArrowRight aria-hidden="true" /></Link>
          </SectionHeading>
          {waitingOnly && <div><Button onClick={() => setWaitingOnly(false)}>Ver todas as consultas</Button></div>}
          <AppointmentList items={waitingOnly ? waiting : appointments} />
        </section>
        <section className="panel v4-list-panel stack" id="pendencias">
          <SectionHeading title="Pendências clínicas" />
          <div className="v4-pending-heading"><FilePenLine aria-hidden="true" />Evoluções pendentes <span>{pendingProgress}</span></div>
          {pending.map((item) => (
            <Link className="v4-pending-link" key={item.id} to={inSession(item)}>
              <span><strong>{data.patients.find((person) => person.id === item.patientId)?.name || item.guest}</strong><small>{dateLabel(item.date)} · Evolução a revisar</small></span>
              <ArrowRight aria-hidden="true" />
            </Link>
          ))}
          {standaloneDrafts.map((record) => (
            <Link className="v4-pending-link" key={record.id} to={root + "/pacientes/" + record.patientId + "/prontuario?registro=" + record.id}>
              <span><strong>{data.patients.find((person) => person.id === record.patientId)?.name}</strong><small>{dateLabel(record.date)} · Evolução avulsa</small></span>
              <ArrowRight aria-hidden="true" />
            </Link>
          ))}
          {!pendingProgress && <small>Nenhuma evolução pendente.</small>}
          <div className="v4-pending-heading"><FileText aria-hidden="true" />Laudos a assinar <span>{unsigned.length}</span></div>
          {unsigned.map((document) => (
            <button type="button" className="v4-pending-link" key={document.id} onClick={() => open("viewDocument", { document })}>
              <span><strong>{data.patients.find((person) => person.id === document.patientId)?.name}</strong><small>{document.title} · v{document.version}</small></span>
              <ArrowRight aria-hidden="true" />
            </button>
          ))}
          {!unsigned.length && <small>Nenhum laudo aguardando assinatura.</small>}
        </section>
      </div>
    </div>
  );
}

export function Agenda() {
  const { data, open } = useWorkspace();
  const [params, setParams] = useSearchParams();
  const requestedDate = params.get("data");
  const requestedView = params.get("vista");
  const date = /^\d{4}-\d{2}-\d{2}$/.test(requestedDate || "") &&
    Number.isFinite(Date.parse(requestedDate)) ? requestedDate : today();
  const view = ["day", "week", "month"].includes(requestedView) ? requestedView : "week";
  const setDate = (next) => setParams({ data: next, vista: view }, { replace: true });
  const setView = (next) => setParams({ data: date, vista: next }, { replace: true });
  const returnTo = agendaUrl + "?" + new URLSearchParams({ data: date, vista: view });
  return (
    <div className="stack">
      <header className="v4-page-heading spread">
        <div><h1>Agenda</h1><p className="muted">Organize consultas, recepção e retornos.</p></div>
        <Button primary onClick={() => open("appointment", { date })}><CalendarPlus aria-hidden="true" />Novo agendamento</Button>
      </header>
      <section className="panel stack">
        <DateNavigation date={date} view={view} onChange={setDate}>
          <Switcher label="Visualização da agenda" value={view} onChange={setView}
            items={[["day", "Dia"], ["week", "Semana"], ["month", "Mês"]]} />
        </DateNavigation>
        {view !== "day" && (
          <CalendarGrid date={date} view={view} selected={date} choose={setDate} marks={(day) => {
            const items = ordered(data.appointments.filter((item) => item.date === day));
            return {
              label: items.length ? items.length + (items.length === 1 ? " consulta" : " consultas") : "",
              content: items.length > 0 && (
                <span className="v4-calendar-items" aria-hidden="true">
                  <span className="v4-calendar-count">{items.length}</span>
                  {view === "week" && items.slice(0, 3).map((item) => (
                    <span className="v4-calendar-preview" key={item.id}>
                      {item.time} {data.patients.find(({ id }) => id === item.patientId)?.name.split(" ")[0] || item.guest}
                    </span>
                  ))}
                </span>
              )
            };
          }} />
        )}
      </section>
      <section className="panel v4-list-panel stack">
        <SectionHeading title={dateLabel(date, { weekday: "long", day: "numeric", month: "long" })} />
        <AppointmentList items={data.appointments.filter((item) => item.date === date)} returnTo={returnTo} />
      </section>
    </div>
  );
}
