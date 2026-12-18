import { NotebookPen } from "lucide-react";
import { DataTable, DateField, EmptyState, Notice, RowActions } from "../ui/DesignSystem";
import { useEffect, useRef, useState } from "react";
import { adminApi } from "../api/adminApi";
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";

dayjs.extend(utc);
dayjs.extend(timezone);
const editorialZone = "America/Sao_Paulo";

const initialForm = {
  title: "",
  excerpt: "",
  body: "",
  isFeatured: false,
  publishedAt: ""
};

const formatDateTimeLocal = (value) => {
  if (!value) return "";
  return dayjs(value).tz(editorialZone).format("YYYY-MM-DDTHH:mm");
};

export function AdminContentManager({ token }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const firstField = useRef(null);
  const [form, setForm] = useState(initialForm);
  const [editingId, setEditingId] = useState(null);
  const [publication, setPublication] = useState(null);
  const [error, setError] = useState("");

  async function load() {
    setError("");
    try {
      const data = await adminApi.listContents(token);
      setItems(data);
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [token]);

  async function handleSubmit(event) {
    event.preventDefault();
    const action = event.nativeEvent.submitter?.value;
    const { publishedAt, ...payload } = form;
    if (action === "schedule") {
      const instant = publishedAt && dayjs.tz(publishedAt, editorialZone);
      if (!instant || !instant.isValid() || instant.valueOf() <= Date.now()) {
        setError("Escolha uma data e hora futuras no horário de Brasília.");
        return;
      }
      payload.publishedAt = instant.toISOString();
    }
    if (action === "draft") {
      if (publication && !window.confirm("Retirar este conteúdo e voltar para rascunho?")) return;
      payload.publishedAt = null;
    }
    if (action === "publish") payload.publishNow = true;
    setSaving(true);
    setError("");
    try {
      if (editingId) {
        await adminApi.updateContent(token, editingId, payload);
      } else {
        await adminApi.createContent(token, payload);
      }
      setForm(initialForm);
      setEditingId(null);
      setPublication(null);
      await load();
    } catch (submitError) {
      setError(submitError.details?.[0]?.message || submitError.message);
    } finally {
      setSaving(false);
    }
  }

  function handleEdit(item) {
    firstField.current.focus();
    setEditingId(item.id);
    setPublication(item.publishedAt);
    setForm({
      title: item.title,
      excerpt: item.excerpt,
      body: item.body,
      isFeatured: item.isFeatured,
      publishedAt: formatDateTimeLocal(item.publishedAt)
    });
  }

  async function handleDelete(id) {
    if (!window.confirm("Deseja excluir este conteúdo?")) return;
    try {
      await adminApi.deleteContent(token, id);
      await load();
    } catch (deleteError) {
      setError(deleteError.message);
    }
  }

  return (
    <section className="panel admin-card">
      <h2>{editingId ? "Editar conteúdo" : "Conteúdos do site"}</h2>
      <form className="admin-form vertical" onSubmit={handleSubmit}>
        <label>
          Título
          <input
            ref={firstField}
            type="text"
            minLength={5}
            maxLength={180}
            value={form.title}
            onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))}
            required
          />
        </label>
        <label>
          Resumo
          <input
            type="text"
            minLength={10}
            maxLength={320}
            value={form.excerpt}
            onChange={(event) => setForm((prev) => ({ ...prev, excerpt: event.target.value }))}
            required
          />
        </label>
        <label>
          Conteúdo completo
          <textarea
            rows={6}
            minLength={30}
            value={form.body}
            onChange={(event) => setForm((prev) => ({ ...prev, body: event.target.value }))}
            required
          />
        </label>
        <div className="admin-form publication">
          <DateField
            label="Data e hora de publicação (Brasília)"
            type="datetime-local"
            value={form.publishedAt}
            onChange={(event) => setForm((prev) => ({ ...prev, publishedAt: event.target.value }))}
          />
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={form.isFeatured}
              onChange={(event) => setForm((prev) => ({ ...prev, isFeatured: event.target.checked }))}
            />
            Destacar
          </label>
        </div>
        <div className="actions">
          <button className="btn btn-primary" type="submit" disabled={saving}>{saving ? "Salvando…" : publication ? "Salvar alterações" : "Salvar rascunho"}</button>
          {(!publication || Date.parse(publication) > Date.now()) && <button className="btn btn-ghost" type="submit" value="publish" disabled={saving}>Publicar agora</button>}
          <button className="btn btn-ghost" type="submit" value="schedule" disabled={saving}>Agendar publicação</button>
          {publication && <button className="btn btn-ghost" type="submit" value="draft" disabled={saving}>Retirar publicação</button>}
          {editingId ? (
            <button
              className="btn btn-ghost"
              type="button"
              onClick={() => {
                setEditingId(null);
                setPublication(null);
                setForm(initialForm);
              }}
            >
              Cancelar
            </button>
          ) : null}
        </div>
      </form>
      <Notice>{error}</Notice>
      <DataTable
        label="Conteúdos"
        columns={["Título", "Publicação", "Destaque", "Ações"]}
        loading={loading}
        empty={
          !items.length &&
          !error && (
            <EmptyState icon={NotebookPen} title="Nenhum conteúdo cadastrado">
              <p>Use o formulário acima para criar seu primeiro texto.</p>
            </EmptyState>
          )
        }
      >
        {items.map((item) => (
          <tr key={item.id}>
            <td data-label="Título">{item.title}</td>
            <td data-label="Publicação">
              {item.publishedAt
                ? (Date.parse(item.publishedAt) > Date.now() ? "Agendado para " : "Publicado em ") + new Date(item.publishedAt).toLocaleString("pt-BR", {
                    dateStyle: "short",
                    timeStyle: "short",
                    timeZone: editorialZone
                  })
                : "Rascunho"}
            </td>
            <td data-label="Destaque">{item.isFeatured ? "Sim" : "Não"}</td>
            <td data-label="Ações">
              <RowActions onEdit={() => handleEdit(item)} onDelete={() => handleDelete(item.id)} />
            </td>
          </tr>
        ))}
      </DataTable>
    </section>
  );
}
