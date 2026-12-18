import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useBlocker } from "react-router-dom";
import { Button, Dialog } from "./shared";

const DraftNavigation = createContext(null);

export function useDraftNavigation() {
  return useContext(DraftNavigation);
}

export function useDraftRegistration(draft) {
  const navigation = useDraftNavigation();
  useEffect(() => navigation.register(draft), [navigation, draft]);
}

export function DraftNavigationProvider({ children }) {
  const drafts = useRef(new Set());
  const [exit, setExit] = useState(null);
  const [saving, setSaving] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const pending = useCallback(() => [...drafts.current].filter((draft) => draft.current.pending()), []);
  const blocker = useBlocker(({ currentLocation, nextLocation }) =>
    (currentLocation.pathname !== nextLocation.pathname || currentLocation.search !== nextLocation.search) &&
    pending().length > 0
  );

  const [navigation] = useState(() => ({
    register(draft) {
      drafts.current.add(draft);
      return () => drafts.current.delete(draft);
    },
    leave(proceed, draft) {
      const affected = draft ? [draft].filter((item) => item.current.pending()) : pending();
      if (affected.length) setExit({ proceed, affected });
      else proceed();
    }
  }));

  useEffect(() => {
    function prevent(event) {
      if (pending().length) {
        event.preventDefault();
        if (event.type === "beforeunload") event.returnValue = true;
      }
    }
    window.addEventListener("beforeunload", prevent);
    window.addEventListener("before-session-expired", prevent);
    return () => {
      window.removeEventListener("beforeunload", prevent);
      window.removeEventListener("before-session-expired", prevent);
    };
  }, [pending]);

  const affected = exit?.affected || (blocker.state === "blocked" ? pending() : []);
  const open = Boolean(exit || blocker.state === "blocked");

  function cancel() {
    if (saving) return;
    if (blocker.state === "blocked") blocker.reset();
    setExit(null);
    setConfirmDiscard(false);
  }

  function proceed() {
    setExit(null);
    setConfirmDiscard(false);
    if (exit) exit.proceed();
    else blocker.proceed();
  }

  async function saveAndLeave() {
    setSaving(true);
    try {
      for (const item of affected) {
        if (!await item.current.save()) {
          if (blocker.state === "blocked") blocker.reset();
          setExit(null);
          return;
        }
      }
      proceed();
    } finally {
      setSaving(false);
    }
  }

  async function discard() {
    setSaving(true);
    try {
      for (const item of affected) await item.current.discard();
      proceed();
    } finally {
      setSaving(false);
    }
  }

  return (
    <DraftNavigation.Provider value={navigation}>
      {children}
      {open && <Dialog title={confirmDiscard ? "Descartar alterações?" : "Alterações não salvas"} close={cancel}>
        <p>{confirmDiscard ? "As alterações locais serão perdidas. A última versão gravada será mantida."
          : "Escolha como sair ou volte à edição."}</p>
        <div className="actions">
          <Button data-initial-focus disabled={saving} onClick={cancel}>Continuar editando</Button>
          {confirmDiscard ? (
            <Button disabled={saving} onClick={discard}>Confirmar descarte</Button>
          ) : <>
            <Button primary disabled={saving} onClick={saveAndLeave}>{saving ? "Salvando…" : "Salvar e sair"}</Button>
            <Button disabled={saving} onClick={() => setConfirmDiscard(true)}>Descartar alterações</Button>
          </>}
        </div>
      </Dialog>}
    </DraftNavigation.Provider>
  );
}
