import { useRef, useState } from "react";
import { api } from "../platform/shared";
import { useDraftRegistration } from "./draftNavigation";
import { today } from "./records";
import { workspaceApi } from "./remote";
import { useWorkspace } from "./shared";

export function useProgressDraft(initial) {
  const { save } = useWorkspace();
  const [record, setRecord] = useState(initial);
  const [feedback, setFeedback] = useState("");
  const [failure, setFailure] = useState(null);
  const [serverRecord, setServerRecord] = useState(null);
  const [saving, setSaving] = useState(false);
  const live = useRef(record);
  const saved = useRef(record);
  const request = useRef(null);
  const inFlight = useRef(null);
  const registration = useRef(null);

  function replace(next) {
    live.current = next;
    setRecord(next);
  }

  function change(next) {
    replace(next);
    setFeedback("");
    if (failure?.status !== 409) setFailure(null);
  }

  async function store(finalized = false) {
    if (request.current) {
      if (!await request.current) return false;
      if (!finalized && live.current === saved.current) return true;
    }
    const snapshot = live.current;
    if (snapshot.finalized) return true;
    if (!snapshot.appointmentId && (!snapshot.date || snapshot.date > today() || !snapshot.context?.trim())) {
      setFeedback("Informe a data efetiva e o contexto do registro.");
      return false;
    }
    setFeedback("");
    setFailure(null);
    setSaving(true);
    inFlight.current = snapshot;
    const work = (async () => {
      try {
        const result = await save({
          url: workspaceApi + "/progress/" + snapshot.id, method: "PUT", throwOnError: true, signal: AbortSignal.timeout(30000),
          body: { ...snapshot, revision: snapshot.revision || 0, finalized }
        });
        const persisted = { ...snapshot, revision: result.revision, finalized };
        saved.current = persisted;
        replace(live.current === snapshot ? persisted : { ...live.current, revision: result.revision });
        setServerRecord(null);
        return true;
      } catch (error) {
        setFailure(error);
        return false;
      } finally {
        request.current = null;
        inFlight.current = null;
        setSaving(false);
      }
    })();
    request.current = work;
    return await work && live.current === saved.current;
  }

  async function compare() {
    const snapshot = live.current;
    const query = snapshot.appointmentId ? { appointment: snapshot.appointmentId, view: "session" } : { patient: snapshot.patientId, view: "profile" };
    try {
      const data = await api(workspaceApi + "?" + new URLSearchParams(query));
      const current = data.progress.find((item) => item.id === snapshot.id ||
        (snapshot.appointmentId && item.appointmentId === snapshot.appointmentId));
      setServerRecord(current || null);
      setFeedback(current ? "" : "A versão gravada não está disponível neste prontuário.");
    } catch (error) {
      setFeedback(error.status === 401 ? "Entre novamente em outra aba e tente comparar." : "Falha ao consultar a versão gravada.");
    }
  }

  function keepEdits() {
    if (!serverRecord || serverRecord.finalized) return;
    saved.current = serverRecord;
    replace({ ...live.current, id: serverRecord.id, revision: serverRecord.revision });
    setServerRecord(null);
    setFailure(null);
  }

  registration.current = {
    pending: () => Boolean(request.current) || live.current !== saved.current,
    async save() {
      if (request.current && !await request.current) return false;
      return live.current === saved.current || await store();
    },
    async discard() {
      await request.current;
      replace(saved.current);
      setFailure(null);
      setFeedback("");
      setServerRecord(null);
    }
  };
  useDraftRegistration(registration);

  return {
    record, change, store, saving, feedback, failure, compare, serverRecord, keepEdits, registration,
    status: saving ? (record === inFlight.current ? "Salvando…" : "Salvando a versão anterior. Alterações não salvas.")
      : failure?.status === 409 ? "Conflito" : failure ? "Falha ao salvar"
      : record !== saved.current ? "Alterações não salvas" : record.revision ? "Salvo" : ""
  };
}
