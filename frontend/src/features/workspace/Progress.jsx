import { useState } from "react";
import { FilePenLine, LockKeyhole } from "lucide-react";
import { Notice } from "../../ui/DesignSystem";
import { SaveStatus } from "../../ui/SaveStatus";
import { useRequest } from "../platform/shared";
import RichEditor from "../platform/RichEditor";
import { blankDoc, builtInTemplates, dateLabel, docText, id, today } from "./records";
import { Button, Dialog, SectionHeading, useWorkspace } from "./shared";
import { workspaceApi } from "./remote";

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
      {record.rich && docText(record.rich).trim() && <RichEditor key={record.id} content={record.rich} label="Registro clínico" readOnly />}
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

export function ProgressFeedback({ draft }) {
  const { feedback, status, failure, compare, serverRecord, keepEdits } = draft;
  return <>
    <SaveStatus>{status}</SaveStatus>
    <Notice>{feedback || (failure?.status === 401
      ? "A sessão expirou. Entre novamente em outra aba e volte aqui para salvar."
      : failure?.status === 409 ? "A versão gravada mudou. Compare com a sua edição antes de tentar novamente."
      : failure && (failure.status ? failure.message : "Verifique sua conexão e tente salvar novamente."))}</Notice>
    {failure?.status === 401 && <div><a className="btn btn-ghost" href="/admin/login" target="_blank" rel="noreferrer">Entrar em outra aba ↗</a></div>}
    {failure?.status === 409 && <div><Button onClick={compare}>Consultar versão gravada</Button></div>}
    {serverRecord && <div className="panel stack">
      <h3>Versão gravada</h3>
      <ProgressContent record={serverRecord} />
      {serverRecord.finalized ? <p>A versão gravada foi finalizada. Correções no prontuário são feitas por adendo.</p> :
        <div><Button onClick={keepEdits}>Usar esta revisão e manter minha edição</Button></div>}
    </div>}
  </>;
}

export function ProgressEditor({ draft, archived = false, onSaved }) {
  const { open, busy } = useWorkspace();
  const { record, change, store } = draft;
  const [instructions, setInstructions] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const standalone = !record.appointmentId;
  const models = useRequest(!record.finalized && !archived ? workspaceApi + "/templates" : null);
  const templates = [...builtInTemplates, ...(models.data?.templates || [])];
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
    if (await store(finalize)) {
      setConfirm(false);
      onSaved?.();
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
          {!templates.some(({ id }) => id === record.templateId) && <option value={record.templateId || ""}>{record.template}</option>}
          {templates.map((template) => <option key={template.id} value={template.id}>{template.name}</option>)}
        </select>
      </label>
      {models.feedback}
      {record.templateDoc && (
        <details className="v4-details" onToggle={(event) => setInstructions(event.currentTarget.open)}>
          <summary>Instruções do modelo</summary>
          {instructions && <RichEditor key={record.templateId} content={record.templateDoc} readOnly label="Instruções do modelo" />}
        </details>
      )}
      {record.templateId === "free" ? (
        <RichEditor key={record.id + "-free"} compact content={record.rich || blankDoc} label="Registro clínico"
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
      {!confirm && <ProgressFeedback draft={draft} />}
      <div className="actions">
        <Button disabled={busy} onClick={() => submit(false)}>Salvar rascunho</Button>
        <Button primary disabled={!nonempty || busy} onClick={() => setConfirm(true)}>Finalizar evolução</Button>
      </div>
      {confirm && (
        <Dialog title="Finalizar evolução" close={() => setConfirm(false)}>
          <p>A evolução será preservada. Registre futuras correções por adendo.</p>
          <ProgressFeedback draft={draft} />
          <div className="actions">
            <Button onClick={() => setConfirm(false)}>Voltar</Button>
            <Button primary disabled={busy} onClick={() => submit(true)}>Confirmar finalização</Button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
