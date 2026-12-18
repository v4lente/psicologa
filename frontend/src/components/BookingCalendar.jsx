import { ChevronLeft, ChevronRight } from "lucide-react";
import { Notice } from "../ui/DesignSystem";
import dayjs from "dayjs";
import "dayjs/locale/pt-br";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { publicApi } from "../api/publicApi";

const locale = "pt-br";
const weekdayLabels = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const emptyForm = { patientName: "", email: "", phone: "" };
const idle = { type: "", message: "" };
const timeZone = "America/Sao_Paulo";
const clinicDay = () => new Intl.DateTimeFormat("sv-SE", { timeZone }).format(new Date());
const fullDate = (date) => dayjs(date).locale(locale).format("dddd, D [de] MMMM [de] YYYY");
const contactFields = [
  { name: "patientName", label: "Nome completo", autoComplete: "name", min: 3, max: 120, type: "text" },
  { name: "email", label: "E-mail", autoComplete: "email", max: 150, type: "email" },
  { name: "phone", label: "Telefone", autoComplete: "tel", min: 8, max: 30, type: "tel" }
];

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
  const [calendar, setCalendar] = useState(null);
  const [calendarError, setCalendarError] = useState(false);
  const today = dayjs(calendar?.data.today || clinicDay());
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
  const [errors, setErrors] = useState({});
  const [focusField, setFocusField] = useState("");
  const [uncertain, setUncertain] = useState(false);
  const operation = useRef(null);
  const preferredSlot = useRef("");
  const bookingForm = useRef(null);
  const fieldPrefix = useId();
  const days = useMemo(() => buildMonthGrid(visibleMonth), [visibleMonth]);
  const dateLabel = fullDate(selectedDate);
  const month = visibleMonth.format("YYYY-MM");
  const monthData = calendar?.month === month ? calendar.data : null;
  const controlsLocked = saving || uncertain;
  const loading = availability.date !== selectedDate || availability.state === "loading";
  const availabilityError = !loading && availability.state === "error";
  const slots = loading ? [] : availability.slots;
  const canConfirm = !loading && slots.some((slot) => slot.isAvailable && slot.startTime === selectedSlot);

  useEffect(() => {
    let active = true;
    setCalendarError(false);
    publicApi.getBookingCalendar(month).then((data) => {
      if (active) setCalendar({ month, data });
    }, () => { if (active) setCalendarError(true); });
    return () => { active = false; };
  }, [month, retry]);

  useEffect(() => {
    if (focusField && bookingForm.current) {
      bookingForm.current.elements.namedItem(focusField)?.focus();
      setFocusField("");
    }
  }, [focusField, review, canConfirm]);

  useEffect(() => {
    let active = true;
    setAvailability({ date: selectedDate, state: "loading", slots: [] });
    publicApi.getSlots(selectedDate).then(
      (slots) => {
        if (active) {
          setAvailability({ date: selectedDate, state: "ready", slots });
          if (preferredSlot.current) {
            const requested = slots.find((slot) => slot.startTime === preferredSlot.current && slot.isAvailable);
            if (requested) setSelectedSlot(requested.startTime);
            else setStatus({ type: "error", message: "O horário encontrado mudou. Escolha uma vaga disponível." });
            preferredSlot.current = "";
          }
        }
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
    operation.current = null;
    preferredSlot.current = "";
    setErrors({});
  }

  function changeMonth(offset) {
    const month = visibleMonth.add(offset, "month");
    setVisibleMonth(month);
    selectDate((month.isSame(today, "month") ? today : month.startOf("month")).format("YYYY-MM-DD"));
  }

  function chooseNext() {
    const next = monthData.nextAvailable;
    selectDate(next.date);
    setVisibleMonth(dayjs(next.date).startOf("month"));
    if (next.date === selectedDate) {
      if (slots.some((slot) => slot.startTime === next.startTime && slot.isAvailable)) setSelectedSlot(next.startTime);
      else { preferredSlot.current = next.startTime; setRetry((value) => value + 1); }
    } else preferredSlot.current = next.startTime;
  }

  function showFieldErrors(fieldErrors) {
    setErrors(fieldErrors);
    setReview(false);
    const first = contactFields.find(({ name }) => fieldErrors[name]);
    if (first) setFocusField(first.name);
  }

  function reviewContact(event) {
    event.preventDefault();
    const fieldErrors = {};
    for (const { name, label, min, max } of contactFields) {
      const value = form[name].trim();
      if (!value || value.length < (min || 1)) fieldErrors[name] = min
        ? `Informe pelo menos ${min} caracteres.` : `Informe seu ${label.toLowerCase()}.`;
      else if (value.length > max) fieldErrors[name] = `Use até ${max} caracteres.`;
      else if (name === "email" && !event.currentTarget.elements.email.validity.valid) fieldErrors[name] = "Informe um e-mail válido.";
    }
    if (Object.keys(fieldErrors).length) return showFieldErrors(fieldErrors);
    setErrors({});
    setStatus(idle);
    setReview(true);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if ((!canConfirm && !uncertain) || submitting.current || !review) return;
    submitting.current = true;
    setSaving(true);
    setStatus(idle);
    try {
      operation.current ??= {
        ...Object.fromEntries(Object.entries(form).map(([name, value]) => [name, value.trim()])),
        date: selectedDate,
        startTime: selectedSlot,
        operationId: crypto.randomUUID()
      };
      const appointment = await publicApi.createAppointment(operation.current);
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
      const state = { scheduled: "A consulta aguarda confirmação.", confirmed: "A consulta está confirmada.",
        cancelled: "A consulta foi cancelada.", completed: "A consulta foi realizada." };
      const confirmation = `${fullDate(appointment.date || selectedDate)}, às ${appointment.startTime || selectedSlot} (horário de Brasília).`;
      setStatus({ type: "success", message: "Agendamento registrado.", confirmation,
        details: [state[appointment.status || "scheduled"], ...details].filter(Boolean).join(" "), meetLink });
      operation.current = null;
      setUncertain(false);
      setForm(emptyForm);
      setReview(false);
      setSelectedSlot("");
      setRetry((value) => value + 1);
    } catch (error) {
      if (error.status === 422) {
        operation.current = null;
        setUncertain(false);
        const issues = Array.isArray(error.details) ? error.details : [];
        showFieldErrors(Object.fromEntries(issues.filter(({ path }) =>
          contactFields.some(({ name }) => name === path?.[0])).map(({ path, message }) => [path[0], message])));
        setStatus({ type: "error", message: "Confira os dados da reserva. Seus dados e o horário foram mantidos." });
      } else if (error.status === 409) {
        operation.current = null;
        setUncertain(false);
        setReview(false);
        setSelectedSlot("");
        setStatus({ type: "error", message: "Esse horário não está mais disponível. Seus dados foram mantidos. Escolha outro horário." });
        setRetry((value) => value + 1);
      } else {
        setUncertain(true);
        setStatus({ type: "error", message: "O resultado do envio ainda é desconhecido. Confira esta mesma tentativa para recuperar a confirmação." });
      }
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
              Escolha uma data
            </h3>
            <div className="calendar-head">
              <button
                className="btn btn-ghost month-btn"
                type="button"
                aria-label="Mês anterior"
                disabled={controlsLocked || !visibleMonth.isAfter(today, "month")}
                onClick={() => changeMonth(-1)}
              >
                <ChevronLeft />
              </button>
              <strong aria-live="polite">{visibleMonth.locale(locale).format("MMMM [de] YYYY")}</strong>
              <button
                className="btn btn-ghost month-btn"
                type="button"
                aria-label="Próximo mês"
                disabled={controlsLocked}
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
                const hasSlots = monthData?.availableDays.includes(iso);
                return (
                  <button
                    key={iso}
                    type="button"
                    className={`day-btn ${isSelected ? "selected" : ""}`}
                    aria-label={fullDate(iso) + (hasSlots ? ", com vagas" : monthData && isCurrentMonth ? ", sem vagas" : "")}
                    aria-pressed={isSelected}
                    disabled={controlsLocked || !isCurrentMonth || date.isBefore(today, "day") || Boolean(monthData && !hasSlots && !isSelected)}
                    onClick={() => selectDate(iso)}
                  >
                    {date.format("D")}
                    {hasSlots && isCurrentMonth && <span className="calendar-available" aria-hidden="true">•</span>}
                  </button>
                );
              })}
            </div>
            <div className="actions booking-calendar-actions">
              {monthData?.nextAvailable && <button className="btn btn-ghost" type="button" disabled={controlsLocked} onClick={chooseNext}>Próximo horário disponível</button>}
              {monthData && !monthData.nextAvailable && <p role="status">Sem vagas nos próximos 62 dias a partir do mês exibido.</p>}
              {calendarError && <><p role="status">Não foi possível verificar as vagas do calendário.</p><button className="btn btn-ghost" type="button"
                disabled={controlsLocked} onClick={() => setRetry((value) => value + 1)}>Atualizar calendário</button></>}
            </div>
          </article>
          <article className="panel">
            <h3 className="step-title">
              Escolha um horário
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
                disabled={!slot.isAvailable || controlsLocked}
                  onClick={() => {
                    setSelectedSlot(slot.startTime);
                    setStatus(idle);
                    setReview(false);
                    setErrors({});
                    operation.current = null;
                  }}
                >
                  {slot.startTime}
                </button>
              ))}
            </div>
            {(canConfirm || uncertain) && (
              <form
                className="booking-form"
                noValidate
                ref={bookingForm}
                onSubmit={review ? handleSubmit : reviewContact}
              >
                <h3 className="step-title">
                  {review ? "Revise o agendamento" : "Informe seu contato"}
                </h3>
                {review ? (
                  <>
                    <p>
                      {dateLabel}, às {selectedSlot} (horário de Brasília)
                    </p>
                    <p className="booking-contact-summary">
                      {form.patientName} · {form.email} · {form.phone}
                    </p>
                    <button className="btn btn-primary" type="submit" disabled={saving}>
                      {saving ? "Enviando…" : uncertain ? "Conferir minha reserva" : "Enviar agendamento"}
                    </button>
                    <button
                      className="btn btn-ghost"
                      type="button"
                      disabled={controlsLocked}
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
                    {contactFields.map(({ name, label, autoComplete, type }) => <label key={name}>
                      {label}
                      <input name={name} value={form[name]} type={type} autoComplete={autoComplete} required disabled={saving}
                        aria-invalid={Boolean(errors[name])} aria-describedby={errors[name] ? fieldPrefix + name : undefined}
                        onChange={(event) => {
                          setForm({ ...form, [name]: event.target.value });
                          setErrors({ ...errors, [name]: undefined });
                        }} />
                      {errors[name] && <span id={fieldPrefix + name} className="booking-field-error">{errors[name]}</span>}
                    </label>)}
                    <button className="btn btn-primary" type="submit">
                      Revisar agendamento
                    </button>
                  </>
                )}
              </form>
            )}
            {status.message && (
              <Notice type={status.type}>
                <p>{status.message}</p>
                {status.confirmation && <p>{status.confirmation}</p>}
                {status.details && <p>{status.details}</p>}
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
