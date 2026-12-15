import { useEffect, useState } from "react";
import { ArrowRight, CalendarCheck, SlidersHorizontal, Video } from "lucide-react";
import { adminApi } from "../api/adminApi";
import { DataTable, DateField, EmptyState, Notice } from "../ui/DesignSystem";

const statuses = {
  scheduled: "Agendado",
  confirmed: "Confirmado",
  cancelled: "Cancelado",
  completed: "Concluído"
};
const integrations = {
  created: "Criado",
  sent: "Enviado",
  failed: "Falha",
  not_configured: "Não configurado",
  pending: "Pendente"
};
const emptyFilters = { dateFrom: "", dateTo: "", status: "" };

function StatusOptions() {
  return Object.entries(statuses).map(([value, label]) => (
    <option key={value} value={value}>
      {label}
    </option>
  ));
}

export function AdminAppointmentsTable({ token, onConfigure }) {
  const [items, setItems] = useState([]);
  const [filters, setFilters] = useState(emptyFilters);
  const [applied, setApplied] = useState(emptyFilters);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState("");
  const filtered = Object.values(applied).some(Boolean);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    adminApi
      .listAppointments(token, applied)
      .then((data) => {
        if (active) setItems(data);
      })
      .catch((err) => {
        if (active) {
          setItems([]);
          setError(err.message);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, applied]);

  function reset() {
    setFilters(emptyFilters);
    setApplied({ ...emptyFilters });
  }

  async function handleStatusChange(id, status) {
    setUpdating(true);
    try {
      await adminApi.updateAppointmentStatus(token, id, status);
      setApplied((prev) => ({ ...prev }));
    } catch (err) {
      setError(err.message);
    } finally {
      setUpdating(false);
    }
  }

  return (
    <section className="panel admin-card">
      <div className="spread">
        <h2>Agendamentos</h2>
        {filtered || Object.values(filters).some(Boolean) ? (
          <button type="button" className="btn btn-text" onClick={reset}>
            Limpar filtros
          </button>
        ) : (
          <button type="button" className="btn btn-text" onClick={onConfigure}>
            <CalendarCheck /> Gerenciar disponibilidade
          </button>
        )}
      </div>
      <form
        className="admin-form filters"
        onSubmit={(event) => {
          event.preventDefault();
          setApplied({ ...filters });
        }}
      >
        <DateField
          label="Data inicial"
          value={filters.dateFrom}
          max={filters.dateTo || undefined}
          onChange={(event) => setFilters({ ...filters, dateFrom: event.target.value })}
        />
        <DateField
          label="Data final"
          value={filters.dateTo}
          min={filters.dateFrom || undefined}
          onChange={(event) => setFilters({ ...filters, dateTo: event.target.value })}
        />
        <label>
          Status
          <select
            value={filters.status}
            onChange={(event) => setFilters({ ...filters, status: event.target.value })}
          >
            <option value="">Todos os status</option>
            <StatusOptions />
          </select>
        </label>
        <button className="btn btn-primary" type="submit" disabled={loading || updating}>
          <SlidersHorizontal /> Filtrar
        </button>
      </form>
      <Notice>{error}</Notice>
      <DataTable
        label="Agendamentos"
        columns={["Paciente", "Contato", "Data e horário", "Meet", "Integrações", "Status"]}
        loading={loading && !items.length}
        empty={
          !items.length &&
          !error && (
            <EmptyState title={filtered ? "Nenhum resultado encontrado" : "Nenhum agendamento ainda"}>
              <p>
                {filtered
                  ? "Tente outro período ou selecione outro status."
                  : "As consultas agendadas pelo site aparecerão aqui."}
              </p>
              {filtered && (
                <button className="btn btn-text" type="button" onClick={reset}>
                  Ver todos os agendamentos <ArrowRight />
                </button>
              )}
            </EmptyState>
          )
        }
      >
        {items.map((item) => (
          <tr key={item.id}>
            <td data-label="Paciente">
              <strong>{item.patientName}</strong>
              {item.notes && <small>{item.notes}</small>}
            </td>
            <td data-label="Contato">
              <div>
                {item.email}
                <small>{item.phone}</small>
              </div>
            </td>
            <td data-label="Data e horário">
              <div>
                {item.date?.slice(0, 10).split("-").reverse().join("/")}
                <small>
                  {item.startTime} – {item.endTime}
                </small>
              </div>
            </td>
            <td data-label="Meet">
              {item.googleMeetLink ? (
                <a className="btn btn-text" href={item.googleMeetLink} target="_blank" rel="noreferrer">
                  <Video /> Abrir
                </a>
              ) : (
                "—"
              )}
            </td>
            <td data-label="Integrações">
              <div>
                <small>Google · {integrations[item.googleCalendarStatus] || "—"}</small>
                <small>WhatsApp · {integrations[item.whatsappStatus] || "—"}</small>
              </div>
            </td>
            <td data-label="Status">
              <select
                className="status-select"
                data-status={item.status}
                aria-label={`Status de ${item.patientName}`}
                disabled={updating || loading}
                value={item.status}
                onChange={(event) => handleStatusChange(item.id, event.target.value)}
              >
                <StatusOptions />
              </select>
            </td>
          </tr>
        ))}
      </DataTable>
    </section>
  );
}
