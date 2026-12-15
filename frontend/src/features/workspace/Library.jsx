import { useState } from "react";
import { Link } from "react-router-dom";
import { Plus } from "lucide-react";
import { EmptyState, Notice } from "../../ui/DesignSystem";
import Editor from "../platform/Editor";
import { blankDoc, builtInTemplates, dateLabel, id, ordered } from "./demo";
import { workspaceApi } from "./remote";
import { Button, Dialog, SectionHeading, useDemo } from "./shared";

export function Reports() {
  const { data, open, live } = useDemo();
  const documents = ordered(data.documents.filter(({ status }) => status !== "Anexado")).reverse();
  return (
    <div className="stack">
      <header className="v4-page-heading"><h1>Laudos</h1><p className="muted">{live ? "Acompanhe os documentos e as assinaturas." : "Acompanhe os documentos e as assinaturas da demonstração."}</p></header>
      <section className="panel stack">
        <SectionHeading title="Documentos clínicos" />
        {documents.length ? documents.map((item) => (
          <div className="v4-index-row" key={item.id}>
            <div><strong>{item.title} · v{item.version}</strong><small>{data.patients.find(({ id }) => id === item.patientId)?.name} · {dateLabel(item.date)}</small></div>
            <span className="badge">{item.status}</span>
            <Button onClick={() => open("viewDocument", { document: item })}>Visualizar documento</Button>
          </div>
        )) : <EmptyState title="Nenhum documento registrado." />}
      </section>
    </div>
  );
}

export function Templates({ reportsEnabled, admin }) {
  const { data, save, error, busy } = useDemo();
  const [creating, setCreating] = useState(false);
  const [instructions, setInstructions] = useState(blankDoc);
  const [invalid, setInvalid] = useState(false);
  return (
    <div className="stack">
      <header className="v4-page-heading spread">
        <div><h1>Modelos de evolução</h1><p className="muted">Escolha textos livres ou personalize os campos de evolução.</p></div>
        <Button primary onClick={() => { setInstructions(blankDoc); setInvalid(false); setCreating(true); }}><Plus aria-hidden="true" />Novo modelo</Button>
      </header>
      <section className="panel stack">
        {[...builtInTemplates, ...data.templates].map((template) => (
          <details className="v4-details" key={template.id}>
            <summary>{template.name}</summary>
            <ul>{template.fields.map((field) => <li key={field}>{field}</li>)}</ul>
          </details>
        ))}
      </section>
      <section className="panel stack">
        <h2>Modelos de laudo</h2>
        {reportsEnabled ? (
          <div className="actions">
            <Link className="btn btn-ghost" to="/profissional/modelos">Meus modelos de laudo</Link>
            {admin && <Link className="btn btn-ghost" to="/admin/modelos">Modelos globais de laudo</Link>}
          </div>
        ) : <p className="muted">A criação de modelos de laudo fica disponível com a biblioteca de modelos da V3 ativa.</p>}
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
            if (await save((data) => ({ ...data, templates: [...data.templates, model] }),
              { url: workspaceApi + "/templates", body: model })) setCreating(false);
          }}>
            <label>Nome do modelo<input name="name" maxLength={80} required /></label>
            <label>Campos, um por linha<textarea name="fields" rows={5} maxLength={500} required /></label>
            <div className="stack"><strong>Instruções do modelo</strong><Editor compact content={instructions} onChange={setInstructions} label="Instruções do modelo" /></div>
            <div><Button primary type="submit" disabled={busy}>Salvar modelo</Button></div>
          </form>
        </Dialog>
      )}
    </div>
  );
}
