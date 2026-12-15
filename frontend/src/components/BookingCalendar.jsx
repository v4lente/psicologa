import { ChevronLeft, ChevronRight } from "lucide-react";
import { Notice } from "../ui/DesignSystem";
import dayjs from "dayjs";
import "dayjs/locale/pt-br";
import { useEffect, useMemo, useRef, useState } from "react";
import { publicApi } from "../api/publicApi";

const locale = "pt-br";
const weekdayLabels = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const emptyForm = { patientName: "", email: "", phone: "" };
const idle = { type: "", message: "" };

function buildMonthGrid(month) {
  const firstOfMonth = month.startOf("month");
  const lastOfMonth = month.endOf("month");
  const start = firstOfMonth.subtract(firstOfMonth.day(), "day");
  const end = lastOfMonth.add(6 - lastOfMonth.day(), "day");
  const dates = [];
  for (let cursor = start; !cursor.isAfter(end, "day"); cursor = cursor.add(1, "day")) {
    dates.push(cursor);
  }
  return dates;
}

export function BookingCalendar() {
  const today = dayjs().startOf("day");
  const [visibleMonth, setVisibleMonth] = useState(today.startOf("month"));
  const [selectedDate, setSelectedDate] = useState(today.format("YYYY-MM-DD"));
  const [availability, setAvailability] = useState({ date: "", state: "loading", slots: [] });
  const [selectedSlot, setSelectedSlot] = useState("");
  const [review, setReview] = useState(false);
  const [status, setStatus] = useState(idle);
  const [retry, setRetry] = useState(0);
  const [saving, setSaving] = useState(false);
  const submitting = useRef(false);
  const [form, setForm] = useState(emptyForm);
  const days = useMemo(() => buildMonthGrid(visibleMonth), [visibleMonth]);
  const dateLabel = dayjs(selectedDate).locale(locale).format("DD [de] MMMM");
  const loading = availability.date !== selectedDate || availability.state === "loading";
  const availabilityError = !loading && availability.state === "error";
  const slots = loading ? [] : availability.slots;
  const canConfirm = !loading && slots.some((slot) => slot.isAvailable && slot.startTime === selectedSlot);

  useEffect(() => {
    let active = true;
    setAvailability({ date: selectedDate, state: "loading", slots: [] });
    publicApi.getSlots(selectedDate).then(
      (slots) => {
        if (active) setAvailability({ date: selectedDate, state: "ready", slots });
      },
      () => {
        if (active) setAvailability({ date: selectedDate, state: "error", slots: [] });
      }
    );
    return () => {
      active = false;
    };
  }, [selectedDate, retry]);

  function selectDate(date) {
    setReview(false);
    setSelectedSlot("");
    setStatus(idle);
    setSelectedDate(date);
  }

  function changeMonth(offset) {
    const month = visibleMonth.add(offset, "month");
    setVisibleMonth(month);
    selectDate((month.isSame(today, "month") ? today : month.startOf("month")).format("YYYY-MM-DD"));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!canConfirm || submitting.current || !review) return;
    submitting.current = true;
    setSaving(true);
    setStatus(idle);
    try {
      const appointment = await publicApi.createAppointment({
        ...form,
        date: selectedDate,
        startTime: selectedSlot
      });
      const details = [];
      if (appointment.googleCalendarStatus === "created") details.push("Evento criado no Google Agenda.");
      if (appointment.whatsappStatus === "sent") details.push("Detalhes enviados no WhatsApp.");
      let meetLink;
      try {
        const url = new URL(appointment.meetLink);
        if (url.origin === "https://meet.google.com") meetLink = url.href;
      } catch {
        /* Uma consulta pode não ter link. */
      }
      setStatus({ type: "success", message: ["Agendamento registrado.", ...details].join(" "), meetLink });
      setForm(emptyForm);
      setReview(false);
      setSelectedSlot("");
      setRetry((value) => value + 1);
    } catch (error) {
      setReview(false);
      setStatus({
        type: "error",
        message:
          error.status === 409
            ? "Esse horário não está mais disponível. Seus dados foram mantidos. Escolha outro horário."
            : "Não foi possível verificar o resultado. Confira a disponibilidade antes de tentar novamente. Seus dados foram mantidos."
      });
      setSelectedSlot("");
      setRetry((value) => value + 1);
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }

  return (
    <section id="agendamento" className="section section-highlight" aria-labelledby="booking-title">
      <div className="container">
        <div className="section-header">
          <p className="overline">Agendamento</p>
          <h2 id="booking-title">Encontre um horário</h2>
          <p>Escolha uma data e veja os horários disponíveis para atendimento.</p>
        </div>
        <div className="booking-layout">
          <article className="panel">
            <h3 className="step-title">
              <span aria-hidden="true">01</span> Escolha uma data
            </h3>
            <div className="calendar-head">
              <button
                className="btn btn-ghost month-btn"
                type="button"
                aria-label="Mês anterior"
                disabled={saving || !visibleMonth.isAfter(today, "month")}
                onClick={() => changeMonth(-1)}
              >
                <ChevronLeft />
              </button>
              <strong aria-live="polite">{visibleMonth.locale(locale).format("MMMM [de] YYYY")}</strong>
              <button
                className="btn btn-ghost month-btn"
                type="button"
                aria-label="Próximo mês"
                disabled={saving}
                onClick={() => changeMonth(1)}
              >
                <ChevronRight />
              </button>
            </div>
            <div className="calendar-grid">
              {weekdayLabels.map((day) => (
                <div key={day} className="weekday" aria-hidden="true">
                  {day}
                </div>
              ))}
              {days.map((date) => {
                const iso = date.format("YYYY-MM-DD");
                const isCurrentMonth = date.isSame(visibleMonth, "month");
                const isSelected = isCurrentMonth && iso === selectedDate;
                return (
                  <button
                    key={iso}
                    type="button"
                    className={`day-btn ${isSelected ? "selected" : ""}`}
                    aria-label={date.locale(locale).format("dddd, D [de] MMMM [de] YYYY")}
                    aria-pressed={isSelected}
                    disabled={saving || !isCurrentMonth || date.isBefore(today, "day")}
                    onClick={() => selectDate(iso)}
                  >
                    {date.format("D")}
                  </button>
                );
              })}
            </div>
          </article>
          <article className="panel">
            <h3 className="step-title">
              <span aria-hidden="true">02</span> Escolha um horário
            </h3>
            <p className="slot-title">{dateLabel}</p>
            <p role="status" className="booking-hint">
              {loading
                ? "Buscando horários…"
                : availabilityError
                  ? "Não foi possível consultar a agenda."
                  : !slots.some((slot) => slot.isAvailable)
                    ? "Não há horários disponíveis nesta data."
                    : "Selecione um horário para preencher seus dados."}
            </p>
            {availabilityError && (
              <button className="btn btn-ghost" type="button" onClick={() => setRetry((value) => value + 1)}>
                Tentar novamente
              </button>
            )}
            <div className="slot-grid">
              {slots.map((slot) => (
                <button
                  key={slot.startTime}
                  type="button"
                  className={`slot-btn ${selectedSlot === slot.startTime ? "selected" : ""}`}
                  aria-pressed={selectedSlot === slot.startTime}
                  disabled={!slot.isAvailable || saving}
                  onClick={() => {
                    setSelectedSlot(slot.startTime);
                    setStatus(idle);
                    setReview(false);
                  }}
                >
                  {slot.startTime}
                </button>
              ))}
            </div>
            {canConfirm && (
              <form
                className="booking-form"
                onSubmit={(event) => {
                  if (review) return handleSubmit(event);
                  event.preventDefault();
                  setReview(true);
                }}
              >
                <h3 className="step-title">
                  <span aria-hidden="true">{review ? "04" : "03"}</span>
                  {review ? "Revise o agendamento" : "Informe seu contato"}
                </h3>
                {review ? (
                  <>
                    <p>
                      {dateLabel}, às {selectedSlot}
                    </p>
                    <p className="booking-contact-summary">
                      {form.patientName} · {form.email} · {form.phone}
                    </p>
                    <button className="btn btn-primary" type="submit" disabled={saving}>
                      {saving ? "Enviando…" : "Enviar agendamento"}
                    </button>
                    <button
                      className="btn btn-ghost"
                      type="button"
                      disabled={saving}
                      onClick={() => setReview(false)}
                    >
                      Editar contato
                    </button>
                  </>
                ) : (
                  <>
                    <p className="booking-hint">
                      Use apenas seus dados de contato. Não é necessário informar o motivo da consulta.
                    </p>
                    <label>
                      Nome completo
                      <input
                        autoComplete="name"
                        name="patientName"
                        value={form.patientName}
                        minLength={3}
                        required
                        disabled={saving}
                        onChange={(event) => setForm({ ...form, patientName: event.target.value })}
                      />
                    </label>
                    <label>
                      E-mail
                      <input
                        type="email"
                        autoComplete="email"
                        name="email"
                        value={form.email}
                        required
                        disabled={saving}
                        onChange={(event) => setForm({ ...form, email: event.target.value })}
                      />
                    </label>
                    <label>
                      Telefone
                      <input
                        type="tel"
                        minLength={8}
                        autoComplete="tel"
                        name="phone"
                        value={form.phone}
                        required
                        disabled={saving}
                        onChange={(event) => setForm({ ...form, phone: event.target.value })}
                      />
                    </label>
                    <button className="btn btn-primary" type="submit">
                      Revisar agendamento
                    </button>
                  </>
                )}
              </form>
            )}
            {status.message && (
              <Notice type={status.type}>
                {status.message}
                {status.meetLink && (
                  <>
                    {" "}
                    <a href={status.meetLink} target="_blank" rel="noopener noreferrer">
                      Abrir no Google Meet
                    </a>
                  </>
                )}
              </Notice>
            )}
          </article>
        </div>
      </div>
    </section>
  );
}
