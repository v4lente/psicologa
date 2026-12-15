import { createContext, useContext, useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import dayjs from "dayjs";
import {
  CalendarDays, Check, ChevronLeft, ChevronRight, CircleCheck, Clock3, Play,
  UserRoundX, Video, X
} from "lucide-react";
import { Button } from "../platform/shared";
import { dateLabel, isoDay, root, today } from "./demo";

export const DemoContext = createContext(null);
export const useDemo = () => useContext(DemoContext);
export { Button };

export const statusInfo = {
  scheduled: ["Agendado", CalendarDays, "blue"],
  confirmed: ["Confirmado", CircleCheck, "green"],
  waiting: ["Aguardando", Clock3, "amber"],
  inSession: ["Em atendimento", Play, "green"],
  completed: ["Realizado", Check, "purple"],
  cancelled: ["Cancelado", X, "red"],
  noShow: ["Não compareceu", UserRoundX, "amber"]
};

export function Status({ value }) {
  const [label, Icon, tone] = statusInfo[value];
  return <span className="badge v4-tag" data-tone={tone}><Icon aria-hidden="true" />{label}</span>;
}

export function Avatar({ name, tone = 0 }) {
  const words = name.trim().split(/\s+/);
  const initials = words.length > 1 ? words[0][0] + words.at(-1)[0] : words[0][0];
  return <span className="v4-avatar" data-variant={tone % 4} aria-hidden="true">{initials.toUpperCase()}</span>;
}

export function ActionLink({ to, primary, children, ...props }) {
  return <Link to={to} className={primary ? "btn btn-primary" : "btn btn-ghost"} {...props}>{children}</Link>;
}

export function Back({ to = root + "/agenda", children = "Agenda" }) {
  return <Link className="btn btn-text" to={to}><ChevronLeft aria-hidden="true" />{children}</Link>;
}

export function SectionHeading({ title, children }) {
  return <div className="spread v4-section-title"><h2>{title}</h2>{children}</div>;
}

export function Switcher({ label, value, onChange, items }) {
  return (
    <div className="v4-switch" role="group" aria-label={label}>
      {items.map(([key, name]) => (
        <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)}>
          {name}
        </button>
      ))}
    </div>
  );
}

export function Dialog({ title, children, close, drawer = false }) {
  const dialog = useRef(null);
  const titleId = useId();
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);
  return (
    <dialog ref={dialog} className={drawer ? "v4-dialog v4-drawer" : "v4-dialog"} aria-labelledby={titleId}
      onCancel={(event) => { event.preventDefault(); event.stopPropagation(); close(); }}>
      <div className="spread v4-dialog-header">
        <h2 id={titleId}>{title}</h2>
        <button type="button" className="v4-icon-button" onClick={close} aria-label="Fechar"><X aria-hidden="true" /></button>
      </div>
      <div className="stack v4-dialog-body">{children}</div>
    </dialog>
  );
}

export function elapsed(start, end = Date.now()) {
  const seconds = Math.max(0, Math.floor((end - start) / 1000));
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((part) => String(part).padStart(2, "0")).join(":");
}

export function Timer({ start }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);
  return <span className="v4-clock"><Clock3 aria-hidden="true" /><time>{elapsed(start, now)}</time></span>;
}

export function MeetLink({ appointment }) {
  const { live } = useDemo();
  const url = live ? appointment?.meet : "https://meet.google.com/";
  if (!url?.startsWith("https://meet.google.com/")) return null;
  return <a href={url} className="btn btn-ghost" target="_blank" rel="noreferrer"><Video aria-hidden="true" />Abrir Google Meet</a>;
}

export function dateWindow(date, view) {
  const day = dayjs(date);
  if (view === "week") return [day.startOf("week"), day.endOf("week")];
  if (view === "month") return [day.startOf("month").startOf("week"), day.endOf("month").endOf("week")];
  return [day, day];
}

export function DateNavigation({ date, view, onChange, children }) {
  const focus = dayjs(date);
  const [start, end] = dateWindow(date, view);
  const label = view === "month" ? dateLabel(date, { month: "long", year: "numeric" })
    : view === "week" ? dateLabel(isoDay(start)) + " – " + dateLabel(isoDay(end))
    : dateLabel(date, { weekday: "long", day: "numeric", month: "long" });
  return (
    <div className="spread v4-date-nav">
      <div className="actions">
        <button type="button" className="v4-icon-button" aria-label="Período anterior" onClick={() => onChange(isoDay(focus.subtract(1, view)))}><ChevronLeft aria-hidden="true" /></button>
        <button type="button" className="v4-icon-button" aria-label="Próximo período" onClick={() => onChange(isoDay(focus.add(1, view)))}><ChevronRight aria-hidden="true" /></button>
        <Button onClick={() => onChange(today())}>Hoje</Button>
        <strong className="v4-date-label" aria-live="polite">{label}</strong>
      </div>
      {children}
    </div>
  );
}

const weekdays = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

export function CalendarGrid({ date, view, selected, choose, marks }) {
  const [start, end] = dateWindow(date, view);
  const days = Array.from({ length: end.diff(start, "day") + 1 }, (_, i) => isoDay(start.add(i, "day")));
  return (
    <div className="v4-calendar" data-view={view}>
      {weekdays.map((day) => <span className="v4-weekday" key={day}>{day}</span>)}
      {days.map((day) => {
        const { content, label } = marks(day);
        return (
          <button type="button" key={day} aria-pressed={day === selected}
            aria-current={day === today() ? "date" : undefined}
            aria-label={[dateLabel(day, { dateStyle: "full" }), label].filter(Boolean).join(", ")}
            data-outside={view === "month" && day.slice(0, 7) !== date.slice(0, 7)}
            onClick={() => choose(day)}>
            <span className="v4-day-number">{Number(day.slice(-2))}</span>
            {content}
          </button>
        );
      })}
    </div>
  );
}
