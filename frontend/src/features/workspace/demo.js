import { useRef, useState } from "react";
import dayjs from "dayjs";

const zone = "America/Sao_Paulo";
export { workspacePath as root } from "./navigation";
export const today = () => new Intl.DateTimeFormat("sv-SE", { timeZone: zone }).format(new Date());
export const dateLabel = (date, options = { dateStyle: "medium" }) =>
  new Intl.DateTimeFormat("pt-BR", options).format(new Date(date + "T12:00:00"));
export const timeLabel = (value) =>
  new Intl.DateTimeFormat("pt-BR", { timeZone: zone, timeStyle: "short" }).format(new Date(value));
export const isoDay = (value) => dayjs(value).format("YYYY-MM-DD");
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

function fixtures() {
  const day = today();
  const relative = (offset) => isoDay(dayjs(day).add(offset, "day"));
  const people = [
    ["maria", "Maria Silva", "1994-03-20", "", "Em acompanhamento"],
    ["joao", "João Pereira", "1988-09-12", "", "Em acompanhamento"],
    ["ana", "Ana Costa", "1998-08-24", "", "Em acompanhamento"],
    ["carlos", "Carlos Mendes", "1984-02-15", "", "Primeira consulta"],
    ["bia", "Beatriz Lima", "1991-11-04", "Bia Lima", "Arquivado"],
    ["luiza", "Luiza Duarte", "1996-04-06", "", "Em acompanhamento"]
  ];
  const patients = people.map(([id, name, birth, social, status]) => ({
    id, name, birth, social, status, archived: status === "Arquivado",
    email: id + "@exemplo.test", phone: "", since: relative(-112), portal: id === "maria" ? "Ativo" : "Sem convite"
  }));
  const appointments = [
    ["m01", "maria", -21, "09:00", "completed"],
    ["m02", "maria", -14, "09:00", "noShow"],
    ["m03", "maria", -7, "09:00", "completed"],
    ["m04", "maria", 0, "09:00", "inSession"],
    ["j01", "joao", 0, "10:00", "waiting"],
    ["a01", "ana", 0, "11:00", "confirmed", "Online"],
    ["c01", "carlos", 0, "14:00", "scheduled"],
    ["l01", "luiza", 0, "15:00", "scheduled", "Online"],
    ["s01", "", 0, "16:00", "confirmed", "Online"],
    ["a00", "ana", -2, "11:00", "completed", "Online"],
    ["b01", "bia", -16, "09:00", "completed"],
    ["m05", "maria", 7, "09:00", "scheduled"],
    ["j02", "joao", 2, "10:00", "confirmed"],
    ["l02", "luiza", 1, "13:00", "cancelled"]
  ].map(([id, patientId, offset, time, status, mode = "Presencial"]) => ({
    id, patientId, date: relative(offset), time, status, mode, minutes: 50,
    arrivedAt: status === "waiting" ? Date.now() - 5 * 60000 : null,
    startedAt: status === "inSession" ? Date.now() - 27 * 60000 : null,
    ...(id === "s01" && { guest: "Sofia Fernandes", email: "sofia@exemplo.test" })
  }));
  const progress = [
    ["e01", "maria", "m01", -21, "Registro inicial", "Mapear a rotina e definir objetivos do acompanhamento."],
    ["e02", "maria", "m03", -7, "Evolução estruturada", "Revisar estratégias de organização da rotina na próxima sessão."],
    ["e03", "bia", "b01", -16, "Texto livre", "Registro fictício de encerramento do acompanhamento."]
  ].map(([id, patientId, appointmentId, offset, template, text]) => ({
    id, patientId, appointmentId, date: relative(offset), created: relative(offset), author: "Psicóloga da demonstração",
    template, fields: [{ label: template === "Evolução estruturada" ? "Plano de acompanhamento" : "Registro clínico", text }],
    finalized: true, addenda: []
  }));
  return {
    patients, appointments, progress, notes: {},
    documents: [
      { id: "d01", patientId: "maria", appointmentId: "m03", date: relative(-7), title: "Laudo psicológico", version: 2, status: "Disponibilizado", text: "Exemplo fictício de laudo disponibilizado no portal." },
      { id: "d02", patientId: "ana", appointmentId: "a00", date: relative(-2), title: "Laudo psicológico", version: 1, status: "Aguardando assinatura", text: "Exemplo fictício de documento para revisão." },
      { id: "d03", patientId: "maria", date: relative(-10), title: "Documento de acompanhamento", version: 1, status: "Anexado", text: "Exemplo fictício de anexo." }
    ],
    plans: [{ id: "p01", patientId: "maria", date: relative(-21), goals: "Construir uma rotina sustentável", next: "Revisar as estratégias combinadas na sessão anterior." }],
    milestones: [{ id: "k01", patientId: "maria", date: relative(-21), title: "Início do acompanhamento", text: "Objetivos iniciais definidos em conjunto." }],
    templates: []
  };
}

// The demo uses only tab-local, fictional data. No clinical API is called here.
export function useDemoStore(owner, enabled = true) {
  const storageKey = "thais:v4:demo:1:" + owner;
  const [data, setData] = useState(() => {
    if (!enabled) return null;
    try {
      return JSON.parse(sessionStorage.getItem(storageKey)) || fixtures();
    } catch {
      return fixtures();
    }
  });
  const current = useRef(data);
  const [error, setError] = useState("");
  function save(update) {
    const next = update(current.current);
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(next));
      current.current = next;
      setData(next);
      setError("");
      return true;
    } catch {
      setError("O navegador não conseguiu salvar a demonstração. Revise o espaço disponível e tente novamente.");
      return false;
    }
  }
  return { data, save, error };
}

export function replace(items, item) {
  return items.some((current) => current.id === item.id)
    ? items.map((current) => current.id === item.id ? item : current)
    : [...items, item];
}

export function isPending(data, appointment) {
  return appointment.status === "completed" &&
    !data.progress.some((record) => record.appointmentId === appointment.id && record.finalized);
}
