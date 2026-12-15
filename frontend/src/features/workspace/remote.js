import { useEffect, useRef, useState } from "react";
import { api } from "../platform/shared";
import { workspacePath } from "./navigation";

export const workspaceApi = "/professional/workspace";

function readUrl(path) {
  const [, page, id] = path.slice(workspacePath.length).split("/");
  if (page === "pacientes" && id) return workspaceApi + "?patient=" + encodeURIComponent(id);
  if (page === "atendimento" && id) return workspaceApi + "?appointment=" + encodeURIComponent(id);
  return workspaceApi;
}

export function useRemoteWorkspace(enabled, path) {
  const url = readUrl(path);
  const urlRef = useRef(url);
  urlRef.current = url;
  const request = useRef(0);
  const saving = useRef(0);
  const [snapshot, setSnapshot] = useState(null);
  const [failure, setFailure] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function refresh() {
    const target = urlRef.current;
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
    if (!enabled) return;
    setError("");
    refresh();
    return () => { request.current += 1; };
  }, [enabled, url]);

  async function save(update, action) {
    if (!action) {
      setError("Esta operação não está disponível neste ambiente.");
      return false;
    }
    saving.current += 1;
    setBusy(true);
    setError("");
    try {
      const response = await api(action.url, action.body, action.method);
      if (action.local) {
        setSnapshot((current) => current?.url === url ? { url, data: update(current.data, response) } : current);
      } else {
        await refresh();
      }
      return response || true;
    } catch (err) {
      setError(err.message);
      return false;
    } finally {
      saving.current -= 1;
      setBusy(saving.current > 0);
    }
  }

  return {
    data: snapshot?.url === url ? snapshot.data : null, save, busy, refresh,
    error: error || (failure?.url === url ? failure.message : ""),
    loadError: failure?.url === url && failure.message
  };
}

export async function savePatient(save, patient, edit = false) {
  const method = edit ? "PUT" : "POST";
  return save((data) => ({
    ...data,
    patients: edit ? data.patients.map((item) => item.id === patient.id ? patient : item) : [...data.patients, patient]
  }), {
    url: "/professional/patients" + (edit ? "/" + patient.id : ""), method,
    body: {
      ...patient, socialName: patient.social, status: patient.careStatus || "active",
      start: patient.start || "", end: patient.end || ""
    }
  });
}
