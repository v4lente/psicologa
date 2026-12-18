import dayjs from "dayjs";

const zone = "America/Sao_Paulo";
export { workspacePath as root } from "./navigation";
export const today = () => new Intl.DateTimeFormat("sv-SE", { timeZone: zone }).format(new Date());
export const dateLabel = (date, options = { dateStyle: "medium" }) =>
  new Intl.DateTimeFormat("pt-BR", options).format(new Date(date + "T12:00:00"));
export const timeLabel = (value) =>
  new Intl.DateTimeFormat("pt-BR", { timeZone: zone, timeStyle: "short" }).format(new Date(value));
export const isoDay = (value) => dayjs(value).format("YYYY-MM-DD");
export function agendaSelection(search) {
  const params = new URLSearchParams(search);
  const rawDate = params.get("data");
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate || "") && isoDay(rawDate) === rawDate;
  const date = validDate ? rawDate : today();
  const rawView = params.get("vista");
  const view = ["day", "week", "month"].includes(rawView) ? rawView : "week";
  return { date, view };
}
export const id = () => crypto.randomUUID();
export const blankDoc = { type: "doc", content: [{ type: "paragraph" }] };
export const docText = (node) =>
  node?.text ?? node?.content?.map(docText).join(node.type === "paragraph" ? "" : "\n") ?? "";
export const ordered = (items) =>
  [...items].sort((a, b) => (a.date + (a.time || "")).localeCompare(b.date + (b.time || "")));

export function age(birth) {
  const date = today();
  return Number(date.slice(0, 4)) - Number(birth.slice(0, 4)) - Number(date.slice(5) < birth.slice(5));
}

export const builtInTemplates = [
  {
    id: "structured", name: "Evolução estruturada",
    fields: [
      "Objetivo da sessão", "Relato do paciente", "Observações clínicas",
      "Intervenções realizadas", "Evolução percebida", "Plano de acompanhamento", "Orientações"
    ]
  },
  { id: "free", name: "Texto livre", fields: ["Registro clínico"] }
];

export function isPending(data, appointment) {
  return appointment.status === "completed" &&
    !data.progress.some((record) => record.appointmentId === appointment.id && record.finalized);
}
