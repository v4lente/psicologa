import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { CalendarPlus, Check, Clock3, FileText } from "lucide-react";
import { Notice } from "../../ui/DesignSystem";
import { useAuth } from "../../context/AuthContext";
import { useRequest } from "../platform/shared";
import { age, dateLabel, docText, id, root, timeLabel, today } from "./records";
import { savePatient, workspaceApi } from "./remote";
import { reportEditorPath } from "./navigation";
import { Button, Dialog, elapsed, MeetLink, Switcher, useWorkspace } from "./shared";

export function PatientForm({ patient, onSave, label = "Salvar paciente" }) {
  const { busy } = useWorkspace();
  return (
    <form className="stack" onSubmit={(event) => {
      event.preventDefault();
      const values = Object.fromEntries(new FormData(event.currentTarget));
      if (!values.name.trim()) return;
      onSave({ ...values, name: values.name.trim(), social: values.social.trim() });
    }}>
      <label>Nome completo<input name="name" defaultValue={patient?.name} required maxLength={100} /></label>
      <label>Nome social<input name="social" defaultValue={patient?.social} maxLength={100} /></label>
      <label>Data de nascimento<input type="date" name="birth" defaultValue={patient?.birth} max={today()} required /></label>
      <label>E-mail<input type="email" name="email" defaultValue={patient?.email} maxLength={140} /></label>
      <label>Telefone<input type="tel" name="phone" defaultValue={patient?.phone} maxLength={25} /></label>
      <div><Button primary type="submit" disabled={busy}>{label}</Button></div>
    </form>
  );
}

export function PatientDialog({ seed, close }) {
  const { save, error } = useWorkspace();
  const navigate = useNavigate();
  return (
    <Dialog title="Novo paciente" close={close}>
      <Notice>{error}</Notice>
      <PatientForm patient={seed} onSave={async (patient) => {
        const result = await savePatient(save, patient);
        if (!result) return;
        close();
        navigate(root + "/pacientes/" + result.id);
      }} />
    </Dialog>
  );
}

export function AppointmentDialog({ item, patientId, date, fromAppointment, close }) {
  const { data, save, error, busy } = useWorkspace();
  const [day, setDay] = useState(date || (item?.date >= today() ? item.date : today()));
  const slots = useRequest(day ? "/professional/slots?date=" + day : null);
  async function submit(event) {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget));
    const result = await save({
      url: workspaceApi + "/appointments", body: {
        patientId: form.patientId, date: form.date, startTime: form.time, mode: form.mode,
        returnFor: fromAppointment || item?.returnFor || undefined, replaces: item?.id
      }
    });
    if (result) close();
  }
  return (
    <Dialog title={fromAppointment ? "Agendar retorno" : item ? "Reagendar consulta" : "Novo agendamento"} close={close}>
      <Notice>{error}</Notice>
      <form className="stack" onSubmit={submit}>
        <label>Paciente
          <select name="patientId" defaultValue={patientId || ""} required>
            <option value="">{item?.guest || "Selecione um paciente"}</option>
            {data.patients.filter((patient) => !patient.archived).map((patient) =>
              <option key={patient.id} value={patient.id}>{patient.social || patient.name}</option>)}
          </select>
        </label>
        <div className="v4-form-grid">
          <label>Data<input type="date" name="date" value={day} onChange={(event) => setDay(event.target.value)} min={today()} required /></label>
          <label>Horário<select key={day} name="time" defaultValue="" required>
            <option value="">Selecione um horário</option>
            {(slots.data || []).map(({ startTime, endTime }) => <option key={startTime} value={startTime}>{startTime} às {endTime}</option>)}
          </select></label>
          <label>Modalidade<select name="mode" defaultValue={item?.mode}><option>Presencial</option><option>Online</option></select></label>
        </div>
        {slots.feedback}
        {slots.data?.length === 0 && <p className="muted">Sem horários disponíveis para a data.</p>}
        <div><Button primary type="submit" disabled={busy || !slots.data?.length}><CalendarPlus aria-hidden="true" />Salvar agendamento</Button></div>
      </form>
    </Dialog>
  );
}

export function ReceptionDialog({ item, close }) {
  const { data, save, error, changeAppointment, busy } = useWorkspace();
  const navigate = useNavigate();
  const { pathname, search: agendaSearch } = useLocation();
  const appointment = data.appointments.find(({ id }) => id === item.id);
  const [patientId, setPatientId] = useState(appointment.patientId || "");
  const [create, setCreate] = useState(false);
  const [search, setSearch] = useState("");
  const [checked, setChecked] = useState(Boolean(appointment.arrivedAt));
  const [localError, setLocalError] = useState("");
  const person = data.patients.find(({ id }) => id === patientId);
  const pastVisit = data.appointments.some((visit) => visit.patientId === patientId && visit.status === "completed");
  const otherActive = data.appointments.some((visit) => visit.status === "inSession" && visit.id !== item.id);
  async function receive(start) {
    if (!person || !checked || person.archived) return;
    if (start && otherActive) {
      setLocalError("Encerre o atendimento em andamento antes de iniciar outro.");
      return;
    }
    if (await changeAppointment(appointment, start ? "inSession" : "waiting", { patientId })) {
      close();
      if (start) navigate(root + "/atendimento/" + appointment.id, {
        state: { returnTo: pathname === root + "/agenda" ? pathname + agendaSearch : undefined }
      });
    }
  }
  return (
    <Dialog drawer title="Receber paciente" close={close}>
      <Notice>{localError || error}</Notice>
      <h3>{person?.name || appointment.guest}</h3>
      <dl className="v4-description">
        {person?.social && <><dt>Nome social</dt><dd>{person.social}</dd></>}
        {person && <><dt>Nascimento</dt><dd>{dateLabel(person.birth)} · {age(person.birth)} anos</dd></>}
        <dt>Consulta</dt><dd>{dateLabel(appointment.date)} · {appointment.time}</dd>
        <dt>Modalidade</dt><dd>{appointment.mode}</dd>
        {person && <><dt>Atendimento</dt><dd>{pastVisit ? "Retorno" : "Primeira consulta"}</dd></>}
        <dt>Chegada</dt><dd>{appointment.arrivedAt ? timeLabel(appointment.arrivedAt) : "A registrar"}</dd>
      </dl>
      {!appointment.patientId && (
        <section className="stack">
          <h3>Vincular paciente do site</h3>
          <label>Buscar paciente<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
          <label>Paciente cadastrado
            <select value={patientId} onChange={(event) => { setPatientId(event.target.value); setChecked(false); }}>
              <option value="">Selecione um paciente</option>
              {data.patients.filter((patient) => !patient.archived && (
                patient.id === patientId || (patient.name + " " + patient.social + " " + patient.email).toLowerCase().includes(search.toLowerCase())
              )).map((patient) => <option key={patient.id} value={patient.id}>{patient.name}</option>)}
            </select>
          </label>
          <div><Button onClick={() => setCreate(!create)}>{create ? "Fechar cadastro" : "Cadastrar paciente"}</Button></div>
          {create && <PatientForm patient={{ name: appointment.guest, email: appointment.email }} label="Cadastrar e selecionar" onSave={async (patient) => {
            const result = await savePatient(save, patient);
            if (result) {
              setPatientId(result.id);
              setChecked(false);
              setCreate(false);
            }
          }} />}
        </section>
      )}
      {person && (
        <label className="checkbox-row">
          <input type="checkbox" checked={checked} onChange={(event) => setChecked(event.target.checked)} />
          Conferi os dados cadastrais e o vínculo deste atendimento.
        </label>
      )}
      {otherActive && <small>Há outro atendimento em andamento.</small>}
      <div className="actions">
        {appointment.mode === "Online" && <MeetLink appointment={appointment} />}
        {!appointment.arrivedAt && <Button disabled={!person || !checked || busy} onClick={() => receive(false)}>Registrar chegada</Button>}
        <Button primary disabled={!person || !checked || otherActive || busy} onClick={() => receive(true)}>Iniciar atendimento</Button>
      </div>
    </Dialog>
  );
}

export function EndDialog({ appointment, notes, flush, close }) {
  const { data, changeAppointment, error, busy } = useWorkspace();
  const navigate = useNavigate();
  const [step, setStep] = useState("");
  const [end] = useState(Date.now);
  const patient = data.patients.find(({ id }) => id === appointment.patientId);
  const record = data.progress.find(({ appointmentId }) => appointmentId === appointment.id);
  const returnVisit = data.appointments.find(({ returnFor, status }) => returnFor === appointment.id &&
    !["cancelled", "noShow"].includes(status));
  if (step === "return") return <AppointmentDialog patientId={patient.id} fromAppointment={appointment.id} close={() => setStep("")} />;
  if (step === "document") return <DocumentDialog patientId={patient.id} appointmentId={appointment.id} close={() => setStep("")} />;
  return (
    <Dialog title="Encerrar atendimento" close={close}>
      <Notice>{error}</Notice>
      <dl className="v4-description">
        <dt>Paciente</dt><dd>{patient.social || patient.name}</dd>
        <dt>Início</dt><dd>{timeLabel(appointment.startedAt)}</dd>
        <dt>Término previsto</dt><dd>{timeLabel(end)}</dd>
        <dt>Duração</dt><dd>{elapsed(appointment.startedAt, end)}</dd>
      </dl>
      <ul className="v4-checklist">
        <li><Check aria-hidden="true" />{docText(notes).trim() ? "Anotações salvas" : "Sem anotações"}</li>
        <li>{record?.finalized ? <Check aria-hidden="true" /> : <Clock3 aria-hidden="true" />}{record?.finalized ? "Evolução finalizada" : "Evolução pendente em Meu dia"}</li>
        <li><CalendarPlus aria-hidden="true" />{returnVisit ? "Retorno em " + dateLabel(returnVisit.date) + " às " + returnVisit.time : "Retorno ainda não agendado"}</li>
      </ul>
      <div className="actions">
        <Button onClick={() => setStep("return")}><CalendarPlus aria-hidden="true" />Agendar retorno</Button>
        <Button onClick={() => setStep("document")}><FileText aria-hidden="true" />Criar documento</Button>
      </div>
      <div className="actions">
        <Button onClick={close}>Voltar</Button>
        <Button primary disabled={busy} onClick={async () => {
          if (await flush() && await changeAppointment(appointment, "completed")) {
            navigate(root);
          }
        }}>Encerrar atendimento</Button>
      </div>
    </Dialog>
  );
}

function ReportForm({ patientId, appointmentId, onCreate }) {
  const { data, save, busy } = useWorkspace();
  const { features } = useAuth();
  const [selected, setSelected] = useState(patientId || "");
  const templates = useRequest(features.templates ? "/professional/templates" : null);
  const visits = data.appointments.filter((item) => item.patientId === selected);
  return (
    <form className="stack" onSubmit={async (event) => {
      event.preventDefault();
      const { label, templateId, appointment } = Object.fromEntries(new FormData(event.currentTarget));
      const model = templates.data?.find((item) => item.id === templateId);
      const result = await save({
        url: "/professional/cases", body: {
          label, patientId: selected, appointmentId: appointmentId || appointment || null,
          templateId: templateId || null, templateVersion: model?.version,
          city: "", identification: "", demand: "", procedure: "", analysis: "", conclusion: "", references: ""
        }
      });
      if (result) onCreate(result.id);
    }}>
      {!patientId && <label>Paciente
        <select value={selected} onChange={(event) => setSelected(event.target.value)} required>
          <option value="">Selecione o paciente</option>
          {data.patients.filter((item) => !item.archived).map((item) => (
            <option value={item.id} key={item.id}>{item.social || item.name}</option>
          ))}
        </select>
      </label>}
      <label>Referência interna<input name="label" minLength={2} maxLength={100} required /></label>
      {!appointmentId && <label>Consulta vinculada
        <select name="appointment" key={selected}>
          <option value="">Sem consulta vinculada</option>
          {visits.map((item) => <option value={item.id} key={item.id}>{dateLabel(item.date)} · {item.time}</option>)}
        </select>
      </label>}
      {features.templates && <label>Modelo de laudo
        <select name="templateId">
          <option value="">Em branco</option>
          {templates.data?.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}
        </select>
      </label>}
      {templates.feedback}
      <div><Button primary type="submit" disabled={busy}>Criar rascunho</Button></div>
    </form>
  );
}

export function ReportDialog({ close }) {
  const { error } = useWorkspace();
  const navigate = useNavigate();
  return (
    <Dialog title="Novo laudo" close={close}>
      <Notice>{error}</Notice>
      <ReportForm onCreate={(id) => {
        close();
        navigate(reportEditorPath + "?case=" + id);
      }} />
    </Dialog>
  );
}

export function DocumentDialog({ patientId, appointmentId, close }) {
  const { save, error, busy } = useWorkspace();
  const [uploadError, setUploadError] = useState("");
  const [kind, setKind] = useState("attachment");
  const [report, setReport] = useState("");
  const { features } = useAuth();
  return (
    <Dialog title="Criar documento" close={close}>
      <Notice>{error || uploadError}</Notice>
      {features.clinical && !report && <Switcher label="Tipo de documento" value={kind} onChange={setKind}
        items={[["attachment", "Anexo PDF"], ["report", "Laudo"]]} />}
      {report ? <>
        <Notice type="success">Rascunho criado.</Notice>
        <Link className="btn btn-primary" target={appointmentId ? "_blank" : undefined} rel="noreferrer"
          to={reportEditorPath + "?case=" + report} onClick={close}>Abrir laudo</Link>
      </> : kind === "report" ? (
        <ReportForm patientId={patientId} appointmentId={appointmentId} onCreate={setReport} />
      ) : <form className="stack" onSubmit={async (event) => {
        event.preventDefault();
        const { title, file } = Object.fromEntries(new FormData(event.currentTarget));
        if (!file.size || file.size > 2000000) {
          setUploadError("Selecione um PDF de até 2 MB.");
          return;
        }
        setUploadError("");
        const reader = new FileReader();
        reader.onerror = () => setUploadError("Falha ao ler o arquivo.");
        reader.onload = async () => {
          if (await save({ url: workspaceApi + "/attachments", body: { id: id(), patientId, appointmentId, title, file: reader.result } })) close();
        };
        reader.readAsDataURL(file);
      }}>
        <label>Título do anexo<input name="title" required maxLength={100} /></label>
        <label>Documento PDF<input name="file" type="file" accept="application/pdf" required /></label>
        <div><Button primary type="submit" disabled={busy}>Anexar documento</Button></div>
      </form>}
    </Dialog>
  );
}
