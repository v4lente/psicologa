import { useId, useLayoutEffect, useRef } from "react";
import { X } from "lucide-react";

export function Dialog({ title, children, close, drawer = false }) {
  const dialog = useRef(null);
  const titleId = useId();
  useLayoutEffect(() => {
    const element = dialog.current;
    const previous = document.activeElement;
    element.showModal();
    element.querySelector("[data-initial-focus]")?.focus();
    return () => {
      element.close();
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);
  return <dialog ref={dialog} className={drawer ? "v4-dialog v4-drawer" : "v4-dialog"} aria-labelledby={titleId}
    onCancel={(event) => { event.preventDefault(); event.stopPropagation(); close(); }}>
    <div className="spread v4-dialog-header">
      <h2 id={titleId}>{title}</h2>
      <button type="button" className="v4-icon-button" onClick={close} aria-label="Fechar"><X aria-hidden="true" /></button>
    </div>
    <div className="stack v4-dialog-body">{children}</div>
  </dialog>;
}
