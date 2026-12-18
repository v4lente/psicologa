import { useState } from "react";
import { Plus } from "lucide-react";
import { EmptyState, Notice } from "../../ui/DesignSystem";
import RichEditor from "../platform/RichEditor";
import { blankDoc, builtInTemplates, dateLabel, id, ordered } from "./records";
import { workspaceApi } from "./remote";
import { ModelNavigation } from "./ModelNavigation";
import { Button, Dialog, SectionHeading, useWorkspace } from "./shared";

export function Reports() {
  const { data, open } = useWorkspace();
  const documents = ordered(data.documents.filter(({ status }) => status !== "Anexado")).reverse();
  return (
    <div className="stack">
      <header className="v4-page-heading spread"><h1>Laudos</h1>
        <Button primary onClick={() => open("report")}><Plus aria-hidden="true" />Novo laudo</Button>
      </header>
      <section className="panel stack">
        <SectionHeading title="Documentos clínicos" />
        {documents.length ? documents.map((item) => (
          <div className="v4-index-row" key={item.id}>
            <div><strong>{item.title} · v{item.version}</strong><small>{data.patients.find(({ id }) => id === item.patientId)?.name || "Sem paciente vinculado"} · {dateLabel(item.date)}</small></div>
            <span className="badge">{item.status}</span>
            <Button onClick={() => open("viewDocument", { document: item })}>Visualizar documento</Button>
          </div>
        )) : <EmptyState title="Nenhum documento registrado." />}
      </section>
    </div>
  );
}

export function Templates() {
  const { data, save, error, busy } = useWorkspace();
  const [creating, setCreating] = useState(false);
  const [instructions, setInstructions] = useState(blankDoc);
  const [invalid, setInvalid] = useState(false);
  return (
    <div className="stack">
      <header className="v4-page-heading spread">
        <div><h1>Modelos de evolução</h1><p className="muted">Escolha textos livres ou personalize os campos de evolução.</p></div>
        <Button primary onClick={() => { setInstructions(blankDoc); setInvalid(false); setCreating(true); }}><Plus aria-hidden="true" />Novo modelo</Button>
      </header>
      <ModelNavigation />
      <section className="panel stack">
        {[...builtInTemplates, ...data.templates].map((template) => (
          <details className="v4-details" key={template.id}>
            <summary>{template.name}</summary>
            <ul>{template.fields.map((field) => <li key={field}>{field}</li>)}</ul>
          </details>
        ))}
      </section>
      {creating && (
        <Dialog title="Novo modelo de evolução" close={() => setCreating(false)}>
          <Notice>{invalid ? "Informe um nome e pelo menos um campo." : error}</Notice>
          <form className="stack" onSubmit={async (event) => {
            event.preventDefault();
            const values = new FormData(event.currentTarget);
            const name = values.get("name").trim();
            const fields = [...new Set(values.get("fields").split("\n").map((field) => field.trim()).filter(Boolean))];
            if (!name || !fields.length) { setInvalid(true); return; }
            const model = { id: id(), name, fields, instructions };
            if (await save({ url: workspaceApi + "/templates", body: model })) setCreating(false);
          }}>
            <label>Nome do modelo<input name="name" maxLength={80} required /></label>
            <label>Campos, um por linha<textarea name="fields" rows={5} maxLength={500} required /></label>
            <div className="stack"><strong>Instruções do modelo</strong><RichEditor compact content={instructions} onChange={setInstructions} label="Instruções do modelo" /></div>
            <div><Button primary type="submit" disabled={busy}>Salvar modelo</Button></div>
          </form>
        </Dialog>
      )}
    </div>
  );
}
