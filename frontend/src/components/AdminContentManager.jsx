import { NotebookPen, Plus, Check } from "lucide-react";
import { DataTable, DateField, EmptyState, Notice, RowActions } from "../ui/DesignSystem";
import { useEffect, useRef, useState } from "react";
import { adminApi } from "../api/adminApi";

const initialForm = {
  title: "",
  excerpt: "",
  body: "",
  isFeatured: false,
  publishedAt: ""
};

const formatDateTimeLocal = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

export function AdminContentManager({ token }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const firstField = useRef(null);
  const [form, setForm] = useState(initialForm);
  const [editingId, setEditingId] = useState(null);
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
    setSaving(true);
    setError("");
    try {
      const payload = {
        ...form,
        publishedAt: form.publishedAt ? new Date(form.publishedAt).toISOString() : null
      };
      if (editingId) {
        await adminApi.updateContent(token, editingId, payload);
      } else {
        await adminApi.createContent(token, payload);
      }
      setForm(initialForm);
      setEditingId(null);
      await load();
    } catch (submitError) {
      setError(submitError.message);
    } finally {
      setSaving(false);
    }
  }

  function handleEdit(item) {
    firstField.current.focus();
    setEditingId(item.id);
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
            value={form.title}
            onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))}
            required
          />
        </label>
        <label>
          Resumo
          <input
            type="text"
            value={form.excerpt}
            onChange={(event) => setForm((prev) => ({ ...prev, excerpt: event.target.value }))}
            required
          />
        </label>
        <label>
          Conteúdo completo
          <textarea
            rows={6}
            value={form.body}
            onChange={(event) => setForm((prev) => ({ ...prev, body: event.target.value }))}
            required
          />
        </label>
        <div className="admin-form publication">
          <DateField
            label="Data de publicação (opcional)"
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
          <button className="btn btn-primary" type="submit" disabled={saving}>
            {editingId ? <Check /> : <Plus />}{" "}
            {saving ? "Salvando…" : editingId ? "Salvar" : form.publishedAt ? "Publicar" : "Salvar rascunho"}
          </button>
          {editingId ? (
            <button
              className="btn btn-ghost"
              type="button"
              onClick={() => {
                setEditingId(null);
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
        columns={["Título", "Publicado em", "Destaque", "Ações"]}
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
            <td data-label="Publicado em">
              {item.publishedAt
                ? new Date(item.publishedAt).toLocaleString("pt-BR", {
                    dateStyle: "short",
                    timeStyle: "short"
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
