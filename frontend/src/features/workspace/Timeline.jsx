import { useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import {
  CalendarDays, ChevronRight, FilePenLine, FileText, MessageSquare,
  Paperclip, Phone, Search, Star, Target, TriangleAlert
} from "lucide-react";
import { EmptyState } from "../../ui/DesignSystem";
import { dateLabel, docText, isPending, isoDay, ordered, root, today } from "./records";
import { Button, CalendarGrid, DateNavigation, dateWindow, SectionHeading, statusInfo, Switcher, useWorkspace } from "./shared";
import { useRequest } from "../platform/shared";
import { workspaceApi } from "./remote";

const styles = {
  progress: ["Evolução finalizada", FilePenLine, "green"],
  pending: ["Evolução pendente", FilePenLine, "amber"],
  completed: ["Consulta realizada", MessageSquare, "purple"],
  appointment: ["Consulta", CalendarDays, "blue"],
  document: ["Laudo", FileText, "pink"],
  attachment: ["Documento anexado", Paperclip, "purple"],
  plan: ["Plano terapêutico atualizado", Target, "green"],
  milestone: ["Marco clínico", Star, "amber"],
  contact: ["Contato registrado", Phone, "blue"],
  cancelled: ["Consulta cancelada", statusInfo.cancelled[1], "red"],
  noShow: ["Falta registrada", TriangleAlert, "amber"]
};

function patientEvents(data, patientId) {
  const own = (items) => items.filter((item) => item.patientId === patientId);
  const evolution = own(data.progress);
  const documents = own(data.documents);
  const progressEvent = (record) => ({
    ...record, type: record.finalized ? "progress" : "pending", group: "progress",
    title: record.context || record.template, payload: record,
    search: record.fields.map(({ text }) => text).join(" ") + " " + docText(record.rich) + " " + record.addenda.map(({ text }) => text).join(" ")
  });
  const documentEvent = (document) => ({
    ...document, type: document.status === "Anexado" ? "attachment" : "document",
    group: document.status === "Anexado" ? "attachment" : "document", payload: document, search: document.text
  });
  const appointments = own(data.appointments).map((appointment) => {
    const { status } = appointment;
    const type = ["completed", "cancelled", "noShow"].includes(status) ? status : "appointment";
    const related = [
      ...evolution.filter((record) => record.appointmentId === appointment.id).map(progressEvent),
      ...documents.filter((document) => document.appointmentId === appointment.id).map(documentEvent)
    ];
    if (isPending(data, appointment) && !related.some((event) => event.group === "progress")) {
      related.unshift({
        id: "pending-" + appointment.id, type: "pending", group: "progress", date: appointment.date,
        title: "Evolução a registrar", session: appointment.id
      });
    }
    return {
      ...appointment, type, group: "appointment", childEvents: related,
      title: statusInfo[status][0] + " · " + appointment.time, search: appointment.mode
    };
  });
  return ordered([
    ...appointments,
    ...evolution.filter((record) => !record.appointmentId).map(progressEvent),
    ...documents.filter((record) => !record.appointmentId).map(documentEvent),
    ...own(data.plans).map((item) => ({ ...item, type: "plan", group: "other", title: item.goals, search: item.next })),
    ...own(data.milestones).map((item) => ({ ...item, type: item.type || "milestone", group: "other", search: item.text }))
  ]).reverse();
}

function EventIcon({ type }) {
  const [label, Icon, tone] = styles[type];
  return <span className="v4-tile-icon" data-tone={tone} title={label}><Icon aria-hidden="true" /></span>;
}

function EventRow({ event, compact = false, records }) {
  const { open } = useWorkspace();
  const { pathname, search } = useLocation();
  const returnTo = pathname + search;
  const [label] = styles[event.type];
  const supporting = event.group === "appointment" ? event.mode + " · " + event.minutes + " min" : label;
  const contents = <><span><strong>{event.title}</strong><small>{supporting}</small></span><ChevronRight aria-hidden="true" /></>;
  function detail() {
    if (event.group === "progress") open("viewProgress", { record: event.payload, records });
    if (["document", "attachment"].includes(event.group)) open("viewDocument", { document: event.payload });
    if (event.group === "appointment") open("visit", { item: event });
    if (event.group === "other") open("viewEvent", { event, label });
  }
  return (
    <article className="v4-event">
      <EventIcon type={event.type} />
      <div className="v4-event-body">
        <small>{dateLabel(event.date)} · {label}</small>
        {event.session || ["completed", "inSession"].includes(event.status) ? (
          <Link className="v4-event-link" state={{ returnTo }} to={root + "/atendimento/" + (event.session || event.id)}>{contents}</Link>
        ) : <button type="button" className="v4-event-link" onClick={detail}>{contents}</button>}
        {event.childEvents?.map((child) => child.session ? (
          <Link className="v4-event-child" state={{ returnTo }} to={root + "/atendimento/" + child.session} key={child.id}>
            <EventIcon type={child.type} /><span>{styles[child.type][0]}</span><ChevronRight aria-hidden="true" />
          </Link>
        ) : (
          <button className="v4-event-child" type="button" key={child.id} onClick={() =>
            open(child.group === "progress" ? "viewProgress" : "viewDocument",
              child.group === "progress" ? { record: child.payload, records } : { document: child.payload })
          }>
            <EventIcon type={child.type} />
            <span>{styles[child.type][0]}{compact ? "" : " · " + child.title}</span>
            <ChevronRight aria-hidden="true" />
          </button>
        ))}
      </div>
    </article>
  );
}

const filters = [
  ["all", "Todos"], ["progress", "Evoluções"], ["appointment", "Consultas"],
  ["document", "Laudos"], ["attachment", "Documentos"], ["other", "Outros"]
];
const normalize = (text) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

export function Timeline({ patient, compact = false, current }) {
  const { data, open, mutation } = useWorkspace();
  const [params, setParams] = useSearchParams();
  const [local, setLocal] = useState({});
  const dateParam = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value || "") && isoDay(value) === value ? value : "";
  const get = (name) => (compact ? local[name] : params.get(name)) || "";
  const change = (name, value) => {
    if (compact) setLocal((previous) => ({ ...previous, [name]: value }));
    else setParams((previous) => {
      const next = new URLSearchParams(previous);
      if (value) next.set(name, value);
      else next.delete(name);
      return next;
    }, { replace: true });
  };
  const date = dateParam(get("data")) || today();
  const selected = dateParam(get("dia"));
  const filter = get("tipo") || "all";
  const query = get("busca");
  const from = dateParam(get("de"));
  const to = dateParam(get("ate"));
  const [start, end] = dateWindow(from || to || date, "month");
  const range = new URLSearchParams({ from: from || isoDay(start), to: to || isoDay(end) });
  const timeline = useRequest(compact ? null : workspaceApi + "/patients/" + patient.id + "/timeline?" + range, mutation);
  const source = compact ? data : timeline.data;
  const events = source ? patientEvents(source, patient.id) : [];
  const flat = events.flatMap((event) => [event, ...(event.childEvents || [])]);
  const matches = (event) => (!selected || event.date === selected) && (!from || event.date >= from) &&
    (!to || event.date <= to) && (filter === "all" || event.group === filter) &&
    normalize([event.title, event.search, styles[event.type][0]].filter(Boolean).join(" ")).includes(normalize(query.trim()));
  const filtered = (filter === "all"
    ? events.flatMap((event) => {
      const children = event.childEvents?.filter(matches) || [];
      return matches(event) ? [{ ...event, childEvents: children }] : children;
    })
    : flat.filter(matches).map((event) => ({ ...event, childEvents: [] })))
    .filter(({ id }) => id !== current);
  return (
    <div className="stack v4-timeline">
      {!compact && (
        <section className="panel stack" aria-label="Calendário clínico">
          <DateNavigation date={date} view="month" onChange={(day) => change("data", day)} />
          <CalendarGrid date={date} view="month" selected={selected} choose={(day) => {
            setParams((previous) => {
              const next = new URLSearchParams(previous);
              next.set("data", day);
              if (selected === day) next.delete("dia");
              else next.set("dia", day);
              return next;
            }, { replace: true });
          }} marks={(day) => {
            const daily = flat.filter((event) => event.date === day);
            const types = [...new Set(daily.map(({ type }) => type))];
            return {
              content: daily.length > 0 && (
                <span className="v4-calendar-marks" aria-hidden="true">
                  {types.slice(0, 3).map((type) => <EventIcon key={type} type={type} />)}
                  <small>{daily.length}</small>
                </span>
              ),
              label: daily.length ? daily.length + " registros: " + types.map((type) => styles[type][0]).join(", ") : ""
            };
          }} />
          {selected && (
            <div className="spread"><p>Registros de {dateLabel(selected)}</p><Button onClick={() => change("dia", "")}>Limpar dia selecionado</Button></div>
          )}
        </section>
      )}
      <section className={compact ? "stack" : "panel stack"}>
        <SectionHeading title={compact ? "Histórico" : "Linha do tempo"}>
          {!compact && !patient.archived && <Button onClick={() => open("milestone", { patient })}><Star aria-hidden="true" />Novo marco ou contato</Button>}
        </SectionHeading>
        {compact ? (
          <label>Tipo de registro<select value={filter} onChange={(event) => change("tipo", event.target.value)}>
            {filters.map(([key, label]) => <option value={key} key={key}>{label}</option>)}
          </select></label>
        ) : <Switcher label="Tipo de registro" value={filter} onChange={(value) => change("tipo", value)} items={filters} />}
        <label>Buscar registros
          <span className="v4-search"><Search aria-hidden="true" /><input type="search" placeholder="Buscar no histórico" value={query} onChange={(event) => change("busca", event.target.value)} /></span>
        </label>
        <details className="v4-details">
          <summary>Filtrar por período</summary>
          <div className="v4-form-grid">
            <label>De<input type="date" value={from} max={to || undefined} onChange={(event) => change("de", event.target.value)} /></label>
            <label>Até<input type="date" value={to} min={from || undefined} onChange={(event) => change("ate", event.target.value)} /></label>
          </div>
        </details>
        {!compact && timeline.feedback}
        {source && (filtered.length ? (
          <div className="v4-events">
            {filtered.map((event, index) => (
              <div key={event.id}>
                {filtered[index - 1]?.date.slice(0, 7) !== event.date.slice(0, 7) &&
                  <h3 className="v4-event-month">{dateLabel(event.date, { month: "long", year: "numeric" })}</h3>}
                <EventRow event={event} compact={compact} records={source.progress} />
              </div>
            ))}
          </div>
        ) : <EmptyState title="Nenhum registro corresponde aos filtros." />)}
      </section>
    </div>
  );
}
