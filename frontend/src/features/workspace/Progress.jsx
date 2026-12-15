import { useState } from "react";
import { FilePenLine, LockKeyhole } from "lucide-react";
import { Notice } from "../../ui/DesignSystem";
import Editor from "../platform/Editor";
import { blankDoc, builtInTemplates, dateLabel, docText, id, replace, today } from "./demo";
import { workspaceApi } from "./remote";
import { Button, Dialog, SectionHeading, useDemo } from "./shared";

export function newProgress({ patientId, appointment, author, template = builtInTemplates[0] }) {
  return {
    id: id(), patientId, appointmentId: appointment?.id, date: appointment?.date || today(),
    template: template.name, templateId: template.id, templateDoc: template.instructions,
    fields: template.fields.map((label) => ({ label, text: "" })), addenda: [], author, finalized: false
  };
}

export function ProgressContent({ record }) {
  return (
    <div className="stack v4-progress-content">
      {record.context && <div><strong>Contexto</strong><p>{record.context}</p></div>}
      {record.fields.filter(({ text }) => text?.trim()).map(({ label, text }) =>
        <div key={label}><strong>{label}</strong><p>{text}</p></div>
      )}
      {record.rich && docText(record.rich).trim() && <Editor key={record.id} content={record.rich} label="Registro clínico" readOnly />}
      <small>{record.author} · Lançamento em {dateLabel(record.created || record.date)}
        {record.finalizedOn && " · Finalizada em " + new Date(record.finalizedOn).toLocaleString("pt-BR")}
      </small>
      {record.addenda.map((addendum) => (
        <article className="v4-addendum" key={addendum.id}>
          <strong>Adendo</strong>
          <p>{addendum.text}</p>
          <small>{addendum.author} · {new Date(addendum.created).toLocaleString("pt-BR")}</small>
        </article>
      ))}
    </div>
  );
}

export function ProgressEditor({ record, change, saveRecord, archived = false }) {
  const { data, open, busy, error } = useDemo();
  const [feedback, setFeedback] = useState("");
  const [confirm, setConfirm] = useState(false);
  const standalone = !record.appointmentId;
  const templates = [...builtInTemplates, ...data.templates];
  const nonempty = record.fields.some(({ text }) => text.trim()) || docText(record.rich).trim();
  if (record.finalized || archived) {
    return (
      <div className="stack">
        <div className="spread">
          <span className="badge success"><LockKeyhole aria-hidden="true" />{record.finalized ? "Finalizada" : "Somente leitura"}</span>
          {record.finalized && !archived && <Button onClick={() => open("addendum", { record })}>Registrar adendo</Button>}
        </div>
        <ProgressContent record={record} />
      </div>
    );
  }
  async function submit(finalize) {
    if (standalone && (!record.date || record.date > today() || !record.context?.trim())) {
      setFeedback("Informe a data efetiva e o contexto do registro.");
      return;
    }
    if (finalize && !nonempty) {
      setFeedback("Preencha a evolução antes de finalizar.");
      return;
    }
    if (await saveRecord(finalize)) {
      setFeedback("Rascunho salvo.");
      setConfirm(false);
    }
  }
  return (
    <div className="stack">
      <SectionHeading title="Evolução clínica"><span className="badge v4-tag" data-tone="amber"><FilePenLine aria-hidden="true" />Rascunho</span></SectionHeading>
      {standalone && (
        <div className="v4-form-grid">
          <label>Data efetiva<input type="date" max={today()} required value={record.date}
            onChange={(event) => change({ ...record, date: event.target.value })} /></label>
          <label>Contexto<input value={record.context || ""} maxLength={200}
            onChange={(event) => change({ ...record, context: event.target.value })} required /></label>
        </div>
      )}
      <label>Modelo de evolução
        <select value={record.templateId || ""} onChange={(event) => {
          const template = templates.find(({ id }) => id === event.target.value);
          if ((nonempty || record.created) && !window.confirm("Trocar de modelo e substituir os campos preenchidos?")) return;
          change({
            ...record, template: template.name, templateId: template.id, templateDoc: template.instructions,
            fields: template.fields.map((label) => ({ label, text: "" })), rich: undefined
          });
        }}>
          {!record.templateId && <option value="">{record.template}</option>}
          {templates.map((template) => <option key={template.id} value={template.id}>{template.name}</option>)}
        </select>
      </label>
      {record.templateDoc && (
        <details className="v4-details">
          <summary>Instruções do modelo</summary>
          <Editor key={record.templateId} content={record.templateDoc} readOnly label="Instruções do modelo" />
        </details>
      )}
      {record.templateId === "free" ? (
        <Editor key={record.id + "-free"} compact content={record.rich || blankDoc} label="Registro clínico"
          onChange={(rich) => change({ ...record, rich })} />
      ) : record.fields.map((field, index) => (
        <label key={field.label}>{field.label}
          <textarea rows={3} maxLength={6000} value={field.text} onChange={(event) => {
            const fields = record.fields.map((current, position) =>
              position === index ? { ...current, text: event.target.value } : current);
            change({ ...record, fields });
          }} />
        </label>
      ))}
      <div className="v4-save-line" aria-live="polite">{feedback}</div>
      <div className="actions">
        <Button disabled={busy} onClick={() => submit(false)}>Salvar rascunho</Button>
        <Button primary disabled={!nonempty || busy} onClick={() => { setFeedback(""); setConfirm(true); }}>Finalizar evolução</Button>
      </div>
      {confirm && (
        <Dialog title="Finalizar evolução" close={() => setConfirm(false)}>
          <p>A evolução será preservada. Registre futuras correções por adendo.</p>
          <Notice>{feedback === "Rascunho salvo." ? error : feedback || error}</Notice>
          <div className="actions">
            <Button onClick={() => setConfirm(false)}>Voltar</Button>
            <Button primary disabled={busy} onClick={() => submit(true)}>Confirmar finalização</Button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

export function storeProgress(save, record, finalized) {
  return save((data) => {
    const current = data.progress.find(({ id }) => id === record.id);
    if (current?.finalized || data.patients.find(({ id }) => id === record.patientId)?.archived) return data;
    return {
      ...data,
      progress: replace(data.progress, {
        ...record, created: current?.created || today(), finalized,
        ...(finalized && { finalizedOn: new Date().toISOString() })
      })
    };
  }, {
    url: workspaceApi + "/progress/" + record.id, method: "PUT",
    body: { ...record, revision: record.revision || 0, finalized }
  });
}
