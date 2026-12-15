import { Clock3, Plus, Check } from "lucide-react";
import { DataTable, EmptyState, Notice, RowActions } from "../ui/DesignSystem";
import { useEffect, useRef, useState } from "react";
import { adminApi } from "../api/adminApi";

const weekdayOptions = [
  { value: 0, label: "Domingo" },
  { value: 1, label: "Segunda" },
  { value: 2, label: "Terça" },
  { value: 3, label: "Quarta" },
  { value: 4, label: "Quinta" },
  { value: 5, label: "Sexta" },
  { value: 6, label: "Sábado" }
];

const initialForm = {
  weekday: 1,
  startTime: "08:00",
  endTime: "12:00",
  slotMinutes: 50,
  isActive: true
};

export function AdminAvailabilityManager({ token }) {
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
      const data = await adminApi.listAvailabilities(token);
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
      if (editingId) {
        await adminApi.updateAvailability(token, editingId, form);
      } else {
        await adminApi.createAvailability(token, form);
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

  async function handleDelete(id) {
    if (!window.confirm("Deseja remover esta disponibilidade?")) return;
    try {
      await adminApi.deleteAvailability(token, id);
      await load();
    } catch (deleteError) {
      setError(deleteError.message);
    }
  }

  function handleEdit(item) {
    firstField.current.focus();
    setEditingId(item.id);
    setForm({
      weekday: item.weekday,
      startTime: item.startTime,
      endTime: item.endTime,
      slotMinutes: item.slotMinutes,
      isActive: Boolean(item.isActive)
    });
  }

  return (
    <section className="panel admin-card">
      <h2>{editingId ? "Editar horário" : "Disponibilidade da agenda"}</h2>
      <form className="admin-form availability" onSubmit={handleSubmit}>
        <label>
          Dia da semana
          <select
            ref={firstField}
            value={form.weekday}
            onChange={(event) => setForm((prev) => ({ ...prev, weekday: Number(event.target.value) }))}
          >
            {weekdayOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Início
          <input
            type="time"
            value={form.startTime}
            onChange={(event) => setForm((prev) => ({ ...prev, startTime: event.target.value }))}
            required
          />
        </label>
        <label>
          Fim
          <input
            type="time"
            value={form.endTime}
            onChange={(event) => setForm((prev) => ({ ...prev, endTime: event.target.value }))}
            required
          />
        </label>
        <label>
          Duração (min)
          <input
            type="number"
            min={20}
            max={120}
            value={form.slotMinutes}
            onChange={(event) => setForm((prev) => ({ ...prev, slotMinutes: Number(event.target.value) }))}
            required
          />
        </label>
        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={form.isActive}
            onChange={(event) => setForm((prev) => ({ ...prev, isActive: event.target.checked }))}
          />
          Ativo
        </label>
        <button className="btn btn-primary" type="submit" disabled={saving}>
          {editingId ? <Check /> : <Plus />} {saving ? "Salvando…" : editingId ? "Salvar" : "Adicionar"}
        </button>
        {editingId ? (
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              setEditingId(null);
              setForm(initialForm);
            }}
          >
            Cancelar
          </button>
        ) : null}
      </form>
      <Notice>{error}</Notice>
      <DataTable
        label="Horários cadastrados"
        columns={["Dia", "Início", "Fim", "Duração", "Status", "Ações"]}
        loading={loading}
        empty={
          !items.length &&
          !error && (
            <EmptyState icon={Clock3} title="Nenhum horário cadastrado">
              <p>Adicione um período para abrir horários na agenda.</p>
            </EmptyState>
          )
        }
      >
        {items.map((item) => (
          <tr key={item.id}>
            <td data-label="Dia">{weekdayOptions.find((option) => option.value === item.weekday)?.label}</td>
            <td data-label="Início">{item.startTime}</td>
            <td data-label="Fim">{item.endTime}</td>
            <td data-label="Duração">{item.slotMinutes} min</td>
            <td data-label="Status">
              <span className={item.isActive ? "badge success" : "badge"}>
                {item.isActive ? "Ativo" : "Inativo"}
              </span>
            </td>
            <td data-label="Ações">
              <RowActions onEdit={() => handleEdit(item)} onDelete={() => handleDelete(item.id)} />
            </td>
          </tr>
        ))}
      </DataTable>
    </section>
  );
}
