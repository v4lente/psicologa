import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Notice } from "../../ui/DesignSystem";
import { download } from "../platform/shared";
import { AppointmentRow } from "./Agenda";
import { id, ordered, dateLabel, replace, root, today } from "./demo";
import { StandaloneDraft } from "./Patients";
import { newProgress, ProgressContent } from "./Progress";
import { workspaceApi } from "./remote";
import { ActionLink, Button, Dialog, useDemo } from "./shared";

function SaveForm({ children, onSave, label }) {
  const { error, busy } = useDemo();
  return (
    <form className="stack" onSubmit={(event) => {
      event.preventDefault();
      const values = Object.fromEntries([...new FormData(event.currentTarget)].map(([key, value]) => [key, value.trim()]));
      if (Object.values(values).every(Boolean)) onSave(values);
    }}>
      <Notice>{error}</Notice>
      {children}
      <div><Button type="submit" primary disabled={busy}>{label}</Button></div>
    </form>
  );
}

function Addendum({ record, close }) {
  const { save, author } = useDemo();
  const [addendumId] = useState(id);
  return (
    <Dialog title="Registrar adendo" close={close}>
      <p>O adendo será incluído na evolução de {dateLabel(record.date)}.</p>
      <SaveForm label="Salvar adendo" onSave={async ({ text }) => {
        const addendum = { id: addendumId, text, author, created: new Date().toISOString() };
        if (await save((data) => ({
          ...data,
          progress: data.progress.map((progress) => progress.id === record.id ? {
            ...progress, addenda: [...progress.addenda, addendum]
          } : progress)
        }), { url: workspaceApi + "/progress/" + record.id + "/addenda", body: addendum })) close();
      }}>
        <label>Adendo<textarea name="text" rows={6} maxLength={5000} required /></label>
      </SaveForm>
    </Dialog>
  );
}

function ViewProgress({ record: original, close }) {
  const { data, open } = useDemo();
  const all = ordered(data.progress.filter(({ patientId }) => patientId === original.patientId));
  const [current, setCurrent] = useState(original.id);
  const index = all.findIndex(({ id }) => id === current);
  const record = all[index] || original;
  const patient = data.patients.find(({ id }) => id === record.patientId);
  return (
    <Dialog title="Evolução clínica" close={close}>
      <div className="spread">
        <strong>{dateLabel(record.date)}</strong>
        <span className="badge v4-tag" data-tone={record.finalized ? "green" : "amber"}>{record.finalized ? "Finalizada" : "Rascunho"}</span>
      </div>
      <ProgressContent record={record} />
      <div className="actions">
        <Button disabled={index <= 0} onClick={() => setCurrent(all[index - 1].id)}>Evolução anterior</Button>
        <Button disabled={index + 1 >= all.length} onClick={() => setCurrent(all[index + 1].id)}>Próxima evolução</Button>
      </div>
      {!patient.archived && record.finalized && <div><Button onClick={() => open("addendum", { record })}>Registrar adendo</Button></div>}
      {!patient.archived && !record.finalized && (
        <div><ActionLink onClick={close} to={record.appointmentId ? root + "/atendimento/" + record.appointmentId :
          root + "/pacientes/" + patient.id + "/prontuario?registro=" + record.id}>Revisar rascunho</ActionLink></div>
      )}
    </Dialog>
  );
}

function ViewDocument({ document: initial, close }) {
  const { data, save, error, live } = useDemo();
  const [downloadError, setDownloadError] = useState("");
  const document = data.documents.find(({ id }) => id === initial.id) || initial;
  const patient = data.patients.find(({ id }) => id === document.patientId);
  const next = { "Aguardando assinatura": "Assinado", Assinado: "Disponibilizado" }[document.status];
  return (
    <Dialog title={document.title} close={close}>
      <Notice>{error || downloadError}</Notice>
      <p className="muted">{patient?.name} · v{document.version} · {dateLabel(document.date)}</p>
      <div><span className="badge">{document.status}</span></div>
      {document.text && <p className="v4-prose">{document.text}</p>}
      {document.report && (
        <div><ActionLink to={"/profissional?case=" + document.id} target="_blank" rel="noreferrer">Abrir laudo e versões</ActionLink></div>
      )}
      {document.attachment && (
        <div><Button onClick={async () => {
          try {
            await download(workspaceApi + "/attachments/" + document.id, "documento.pdf");
            setDownloadError("");
          } catch (err) {
            setDownloadError(err.message);
          }
        }}>Baixar PDF</Button></div>
      )}
      {!live && next && !patient.archived && (
        <div><Button onClick={() => save((data) => ({
          ...data, documents: replace(data.documents, { ...document, status: next })
        }))}>{next === "Assinado" ? "Simular assinatura" : "Simular disponibilização"}</Button></div>
      )}
    </Dialog>
  );
}

function AddTimelineEvent({ patient, prior, type, close }) {
  const { save } = useDemo();
  const plan = type === "plan";
  const collection = plan ? "plans" : "milestones";
  return (
    <Dialog title={plan ? "Plano terapêutico" : "Registrar marco ou contato"} close={close}>
      <SaveForm label={plan ? "Salvar revisão" : "Registrar na linha do tempo"} onSave={async (values) => {
        const event = { id: id(), patientId: patient.id, created: today(), ...values };
        if (await save((data) => ({ ...data, [collection]: [...data[collection], event] }),
          { url: workspaceApi + "/" + collection, body: event })) close();
      }}>
        <label>Data efetiva<input name="date" type="date" defaultValue={today()} max={today()} required /></label>
        {plan ? (
          <>
            <label>Objetivos<textarea name="goals" defaultValue={prior?.goals} rows={4} maxLength={4000} required /></label>
            <label>Próximos passos<textarea name="next" defaultValue={prior?.next} rows={4} maxLength={4000} required /></label>
          </>
        ) : (
          <>
            <label>Tipo<select name="type"><option value="milestone">Marco clínico</option><option value="contact">Contato</option></select></label>
            <label>Título<input name="title" maxLength={120} required /></label>
            <label>Descrição<textarea name="text" rows={4} maxLength={4000} required /></label>
          </>
        )}
      </SaveForm>
    </Dialog>
  );
}

function Standalone({ patient, close }) {
  const { author } = useDemo();
  const [record] = useState(() => newProgress({ patientId: patient.id, author }));
  return <Dialog title="Evolução avulsa" close={close}><StandaloneDraft record={record} finish={close} /></Dialog>;
}

function Archive({ patient, close }) {
  const { data, save, error, busy } = useDemo();
  const navigate = useNavigate();
  const hasActive = data.appointments.some((item) => item.patientId === patient.id &&
    ["scheduled", "confirmed", "waiting", "inSession"].includes(item.status) && (item.date >= today() || item.status === "inSession"));
  return (
    <Dialog title="Arquivar acompanhamento" close={close}>
      <p>{hasActive ? "Resolva as consultas em aberto antes de arquivar o acompanhamento." : "O prontuário será preservado para consulta em modo de leitura."}</p>
      <Notice>{error}</Notice>
      <div className="actions">
        <Button onClick={close}>Voltar</Button>
        <Button primary disabled={hasActive || busy} onClick={async () => {
          if (await save((data) => ({
            ...data, patients: replace(data.patients, { ...patient, archived: true, status: "Arquivado" })
          }), { url: "/professional/patients/" + patient.id + "/access", body: { action: "archive", confirmed: true } })) {
            close();
            navigate(root + "/pacientes/" + patient.id);
          }
        }}>Arquivar</Button>
      </div>
    </Dialog>
  );
}

export const clinicalDialogs = {
  addendum: Addendum,
  viewProgress: ViewProgress,
  viewDocument: ViewDocument,
  standalone: Standalone,
  archive: Archive,
  milestone: (props) => <AddTimelineEvent {...props} type="milestone" />,
  plan: (props) => <AddTimelineEvent {...props} type="plan" />,
  visit: ({ item, close }) => <Dialog title="Consulta" close={close}><AppointmentRow item={item} showDate /></Dialog>,
  viewEvent: ({ event, label, close }) => (
    <Dialog title={label} close={close}>
      <small>{dateLabel(event.date)}{event.created && " · Lançamento em " + dateLabel(event.created)}</small>
      <h3>{event.title}</h3>
      <p className="v4-prose">{event.text || event.next}</p>
    </Dialog>
  )
};
