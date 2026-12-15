import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CalendarPlus, Check, FilePlus2, LockKeyhole, PanelRightClose, PanelRightOpen } from "lucide-react";
import { EmptyState, Notice } from "../../ui/DesignSystem";
import Editor from "../platform/Editor";
import { AppointmentRow } from "./Agenda";
import { EndDialog } from "./AppointmentDialogs";
import { age, blankDoc, dateLabel, docText, ordered, root, timeLabel } from "./demo";
import { newProgress, ProgressEditor, storeProgress } from "./Progress";
import { workspaceApi } from "./remote";
import { ActionLink, Avatar, Back, Button, MeetLink, Status, Switcher, Timer, elapsed, useDemo } from "./shared";
import { Timeline } from "./Timeline";

function useNotes(appointmentId, archived) {
  const { data, save, live } = useDemo();
  const [content, setContent] = useState(data.notes[appointmentId] || blankDoc);
  const [status, setStatus] = useState(data.notes[appointmentId] ? "Salvo automaticamente" : "");
  const draft = useRef(null);
  const timeout = useRef(null);
  const persist = useRef(null);
  const revision = useRef(data.noteRevisions?.[appointmentId] || 0);
  const outstanding = useRef(null);
  persist.current = async () => {
    if (outstanding.current && !(await outstanding.current)) return false;
    if (!draft.current || archived) return true;
    const note = draft.current;
    const saved = Promise.resolve(save((state, response) => ({
      ...state, notes: { ...state.notes, [appointmentId]: note },
      noteRevisions: { ...state.noteRevisions, [appointmentId]: response?.revision }
    }), {
      url: workspaceApi + "/appointments/" + appointmentId + "/notes",
      method: "PUT", body: { body: note, revision: revision.current }, local: true
    })).then((result) => {
      if (result?.revision) revision.current = result.revision;
      if (result && draft.current === note) draft.current = null;
      return Boolean(result);
    });
    outstanding.current = saved;
    const ok = await saved;
    if (outstanding.current === saved) outstanding.current = null;
    return ok;
  };
  async function flush() {
    clearTimeout(timeout.current);
    let ok = await persist.current();
    while (ok && draft.current && !archived) ok = await persist.current();
    setStatus(ok ? "Salvo automaticamente" : "Falha ao salvar anotações");
    return ok;
  }
  function change(next) {
    draft.current = next;
    setContent(next);
    setStatus("Salvamento pendente…");
    clearTimeout(timeout.current);
    timeout.current = setTimeout(flush, 2000);
  }
  useEffect(() => {
    const saveOnLeave = () => persist.current();
    const warnPending = (event) => {
      if (draft.current) { event.preventDefault(); event.returnValue = ""; }
    };
    if (live) window.addEventListener("beforeunload", warnPending);
    else window.addEventListener("pagehide", saveOnLeave);
    return () => {
      clearTimeout(timeout.current);
      window.removeEventListener("pagehide", saveOnLeave);
      window.removeEventListener("beforeunload", warnPending);
      saveOnLeave();
    };
  }, [appointmentId, live]);
  return { content, status, change, flush };
}

function Context({ patient, appointment, edit }) {
  const { data, open, live, refresh } = useDemo();
  const last = ordered(data.progress.filter((record) => record.patientId === patient.id && record.finalized &&
    record.appointmentId !== appointment.id && record.date <= appointment.date)).at(-1);
  const plan = ordered(data.plans.filter(({ patientId }) => patientId === patient.id)).at(-1);
  const documents = ordered(data.documents.filter(({ patientId }) => patientId === patient.id)).reverse().slice(0, 3);
  const next = ordered(data.appointments.filter((item) => item.patientId === patient.id && ["scheduled", "confirmed"].includes(item.status) &&
    item.date + item.time > appointment.date + appointment.time))[0];
  const lastVisit = ordered(data.appointments.filter((item) => item.patientId === patient.id && item.status === "completed" &&
    item.date + item.time < appointment.date + appointment.time)).at(-1);
  const followUp = last?.fields.find(({ label }) => label === "Plano de acompanhamento")?.text;
  const preview = last && (followUp || last.fields.find(({ text }) => text)?.text || docText(last.rich) || last.template);
  return (
    <div className="stack v4-session-context">
      <section className="stack">
        <h2>Última evolução</h2>
        {last ? (
          <>
            <small>{dateLabel(last.date)}</small>
            <p>{preview.length > 240 ? preview.slice(0, 240) + "…" : preview}</p>
            <div><Button onClick={() => open("viewProgress", { record: last })}>Ver evolução completa</Button></div>
          </>
        ) : <small>Nenhuma evolução anterior.</small>}
      </section>
      <section className="stack">
        <h2>Plano terapêutico</h2>
        {plan ? <><strong>{plan.goals}</strong><p>{plan.next}</p></> : <small>Nenhum plano registrado.</small>}
        <Link to={root + "/pacientes/" + patient.id + "/plano"}>Consultar plano</Link>
      </section>
      <section className="stack">
        <h2>Continuidade</h2>
        {lastVisit && !data.progress.some((record) => record.appointmentId === lastVisit.id && record.finalized) &&
          <ActionLink to={root + "/atendimento/" + lastVisit.id}>Revisar evolução anterior</ActionLink>}
        <p>{next ? dateLabel(next.date) + " · " + next.time : "Nenhuma consulta futura."}</p>
        {edit && <Button onClick={() => open("appointment", { patientId: patient.id, fromAppointment: appointment.id })}><CalendarPlus aria-hidden="true" />Agendar retorno</Button>}
      </section>
      <section className="stack">
        <h2>Documentos recentes</h2>
        {documents.length ? documents.map((document) => (
          <Button key={document.id} onClick={() => open("viewDocument", { document })}>{document.title} · v{document.version}</Button>
        )) : <small>Nenhum documento registrado.</small>}
        {edit && <Button onClick={() => open("document", { patientId: patient.id, appointmentId: appointment.id })}><FilePlus2 aria-hidden="true" />Novo documento</Button>}
        {live && <button className="btn btn-text" type="button" onClick={refresh}>Atualizar documentos</button>}
      </section>
    </div>
  );
}

function SessionEditor({ patient, appointment }) {
  const { data, save, author, error, busy } = useDemo();
  const [mobileTab, setMobileTab] = useState("write");
  const [editorTab, setEditorTab] = useState(appointment.status === "completed" ? "progress" : "notes");
  const [context, setContext] = useState(true);
  const [closing, setClosing] = useState(false);
  const [record, setRecord] = useState(() => data.progress.find((item) => item.appointmentId === appointment.id) ||
    newProgress({ patientId: patient.id, appointment, author }));
  const existing = data.progress.find((item) => item.appointmentId === appointment.id);
  const displayed = existing?.finalized ? existing : record;
  const active = appointment.status === "inSession";
  const editable = !patient.archived;
  const notes = useNotes(appointment.id, !editable || !active);
  const sessionNumber = ordered(data.appointments.filter((item) => item.patientId === patient.id &&
    ["completed", "inSession"].includes(item.status))).findIndex(({ id }) => id === appointment.id) + 1;
  async function saveEvolution(finalized) {
    const saved = await storeProgress(save, displayed, finalized);
    if (saved?.revision) setRecord((current) => ({ ...current, revision: saved.revision }));
    return saved;
  }
  function copy(text) {
    if (!text.trim() || displayed.finalized) return;
    if (displayed.templateId === "free") {
      const paragraphs = text.split("\n").filter(Boolean).map((line) => ({
        type: "paragraph", content: [{ type: "text", text: line }]
      }));
      const content = [...(displayed.rich?.content || []), ...paragraphs];
      setRecord({ ...displayed, rich: { type: "doc", content } });
    } else {
      const field = displayed.fields.findIndex(({ label }) => label === "Observações clínicas");
      const fields = displayed.fields.map((item, index) => index === Math.max(0, field)
        ? { ...item, text: [item.text, text].filter(Boolean).join("\n") }
        : item);
      setRecord({ ...displayed, fields });
    }
    setEditorTab("progress");
  }
  return (
    <div className="stack v4-session">
      <div className="spread">
        <Back />
        <div className="actions">
          <Status value={appointment.status} />
          {active && <Timer start={appointment.startedAt} />}
          {active && editable && <Button primary disabled={busy} onClick={async () => { if (await notes.flush()) setClosing(true); }}>Encerrar atendimento</Button>}
        </div>
      </div>
      <header className="panel spread">
        <div className="v4-person v4-profile">
          <Avatar name={patient.social || patient.name} />
          <div><h1>{patient.social || patient.name}</h1><p className="muted">{age(patient.birth)} anos · Consulta nº {sessionNumber} · {appointment.mode}</p></div>
        </div>
        <div className="actions">
          {appointment.mode === "Online" && active && <MeetLink appointment={appointment} />}
          <ActionLink to={root + "/pacientes/" + patient.id}>Ficha completa</ActionLink>
        </div>
        {appointment.endedAt && <small>{timeLabel(appointment.startedAt)} às {timeLabel(appointment.endedAt)} · {elapsed(appointment.startedAt, appointment.endedAt)}</small>}
      </header>
      {patient.archived && <Notice type="success">Acompanhamento arquivado. Registros disponíveis para leitura.</Notice>}
      <div className="v4-mobile-switch">
        <Switcher label="Área do atendimento" value={mobileTab} onChange={setMobileTab}
          items={[["history", "Histórico"], ["write", "Atendimento"], ["context", "Contexto"]]} />
      </div>
      <div className="v4-session-grid" data-context={context}>
        <aside className="panel v4-session-history" data-mobile-active={mobileTab === "history"}>
          <Timeline compact patient={patient} current={appointment.id} />
          <Link className="btn btn-text" to={root + "/pacientes/" + patient.id + "/timeline"}>Ver histórico completo</Link>
        </aside>
        <section className="panel stack v4-session-editor" data-mobile-active={mobileTab === "write"}>
          <div className="spread">
            <Switcher label="Registro do atendimento" value={editorTab} onChange={setEditorTab}
              items={[["notes", "Anotações"], ["progress", "Evolução"]]} />
            <button className="v4-icon-button v4-context-toggle" type="button" aria-expanded={context}
              aria-controls="v4-patient-context" aria-label={context ? "Recolher contexto" : "Mostrar contexto"}
              onClick={() => setContext(!context)}>
              {context ? <PanelRightClose aria-hidden="true" /> : <PanelRightOpen aria-hidden="true" />}
            </button>
          </div>
          {editorTab === "notes" ? (
            <>
              <h2>Anotações privadas</h2>
              <p className="v4-private-label"><LockKeyhole aria-hidden="true" />Restritas ao profissional responsável</p>
              <Editor compact label="Anotações privadas" content={notes.content} onChange={notes.change}
                readOnly={!active || !editable} onCopySelection={displayed.finalized ? undefined : copy} />
              {active && editable && (
                <div className="spread">
                  <span className="v4-save-line" aria-live="polite">{notes.status === "Salvo automaticamente" && <Check aria-hidden="true" />}{notes.status}</span>
                  <Button onClick={notes.flush}>Salvar anotações</Button>
                </div>
              )}
            </>
          ) : (
            <ProgressEditor record={displayed} change={setRecord} archived={!editable} saveRecord={saveEvolution} />
          )}
          <Notice>{error}</Notice>
        </section>
        <aside className="panel v4-context-panel" id="v4-patient-context" data-mobile-active={mobileTab === "context"}>
          <Context patient={patient} appointment={appointment} edit={editable} />
        </aside>
      </div>
      {closing && <EndDialog appointment={appointment} notes={notes.content} flush={async () => {
        if (!(await notes.flush())) return false;
        if (!displayed.finalized && (displayed.fields.some(({ text }) => text.trim()) || displayed.rich)) {
          return saveEvolution(false);
        }
        return true;
      }} close={() => setClosing(false)} />}
    </div>
  );
}

export default function ClinicalSession() {
  const { sessionId } = useParams();
  const { data } = useDemo();
  const appointment = data.appointments.find(({ id }) => id === sessionId);
  const patient = data.patients.find(({ id }) => id === appointment?.patientId);
  if (!appointment) return <><Back /><EmptyState title="Consulta não encontrada." /></>;
  if (!patient || !["inSession", "completed"].includes(appointment.status)) {
    return <div className="stack"><Back /><section className="panel stack"><h1>Consulta</h1><AppointmentRow item={appointment} showDate /></section></div>;
  }
  return <SessionEditor key={appointment.id} patient={patient} appointment={appointment} />;
}
