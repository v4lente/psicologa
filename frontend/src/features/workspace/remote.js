import { useEffect, useRef, useState } from "react";
import { api } from "../platform/shared";
import { patientIdPattern, patientTabs, workspacePath } from "./navigation";
import { agendaSelection, isoDay } from "./records";
import { dateWindow } from "./shared";

export const workspaceApi = "/professional/workspace";

function readUrl(path, search) {
  const [, page, id, tab] = path.slice(workspacePath.length).split("/");
  if (!page) return workspaceApi + "/day";
  if (page === "agenda") {
    const { date, view } = agendaSelection(search);
    const [start, end] = dateWindow(date, view);
    return workspaceApi + "/agenda?" + new URLSearchParams({ from: isoDay(start), to: isoDay(end) });
  }
  if (page === "pacientes" && patientIdPattern.test(id || "") && patientTabs.some(([slug]) => slug === (tab || "")))
    return workspaceApi + "?" + new URLSearchParams({ patient: id, view: tab === "timeline" ? "identity" : "profile" });
  if (page === "atendimento" && /^[1-9]\d*$/.test(id || ""))
    return workspaceApi + "?" + new URLSearchParams({ appointment: id, view: "session" });
  if (page === "laudos") return workspaceApi + "/reports";
  if (page === "modelos") return workspaceApi + "/templates";
  return null;
}

const empty = { patients: [], appointments: [], progress: [], documents: [], plans: [], milestones: [], notes: {}, templates: [] };

export function useRemoteWorkspace(path, search) {
  const url = readUrl(path, search);
  const urlRef = useRef(url);
  urlRef.current = url;
  const request = useRef(0);
  const saving = useRef(0);
  const [snapshot, setSnapshot] = useState(null);
  const [failure, setFailure] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [mutation, setMutation] = useState(0);

  async function refresh() {
    const target = urlRef.current;
    if (!target) return true;
    const sequence = ++request.current;
    setFailure(null);
    try {
      const data = await api(target);
      if (sequence === request.current) setSnapshot({ url: target, data });
      return true;
    } catch (err) {
      if (sequence === request.current) setFailure({ url: target, message: err.message });
      return false;
    }
  }
  useEffect(() => {
    setError("");
    refresh();
    return () => { request.current += 1; };
  }, [url]);

  async function save(action) {
    saving.current += 1;
    setBusy(true);
    setError("");
    try {
      const response = await api(action.url, action.body, action.method, false, action.signal);
      if (action.update) {
        setSnapshot((current) => current?.url === url ? { url, data: action.update(current.data, response) } : current);
      } else {
        await refresh();
      }
      setMutation((value) => value + 1);
      return response || true;
    } catch (err) {
      if (action.throwOnError) throw err;
      setError(err.message);
      return false;
    } finally {
      saving.current -= 1;
      setBusy(saving.current > 0);
    }
  }

  return {
    data: !url ? empty : snapshot?.url === url ? { ...empty, ...snapshot.data } : null, save, busy, refresh, mutation,
    error: error || (failure?.url === url ? failure.message : ""),
    loadError: failure?.url === url && failure.message
  };
}

export async function savePatient(save, patient) {
  return save({
    url: "/professional/patients",
    body: {
      ...patient, socialName: patient.social, status: patient.careStatus || "active",
      start: patient.start || "", end: patient.end || ""
    }
  });
}
