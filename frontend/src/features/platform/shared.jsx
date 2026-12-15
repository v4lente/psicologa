import { useState, useEffect } from "react";
import { apiRequest } from "../../api/client";
import { Notice, Loading, EmptyState } from "../../ui/DesignSystem";
export const api = (url, body, method = body ? "POST" : "GET", download = false) =>
  apiRequest(url, { token: "cookie", method, body, download });
export function useRequest(url) {
  const [data, set] = useState(null),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [message, notice] = useState("");
  async function run(work, msg) {
    wait(true);
    fail("");
    notice("");
    try {
      await work();
      notice(msg);
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  const refresh = async () => set(await api(url));
  useEffect(() => {
    let live = true;
    set(null);
    if (url)
      api(url).then(
        (v) => {
          if (live) set(v);
        },
        (e) => {
          if (live) fail(e.message);
        }
      );
    return () => {
      live = false;
    };
  }, [url]);
  return {
    data,
    busy,
    run,
    refresh,
    feedback: (
      <>
        <Notice>{error}</Notice>
        <Notice type="success">{message}</Notice>
        {!error && url && !data && <Loading />}
      </>
    )
  };
}
export function Button({ primary, children, ...props }) {
  return (
    <button type="button" className={primary ? "btn btn-primary" : "btn btn-ghost"} {...props}>
      {children}
    </button>
  );
}
export const br = (v) => v?.slice(0, 10).split("-").reverse().join("/");
export const statuses = {
  scheduled: "Agendada",
  confirmed: "Confirmada",
  completed: "Realizada",
  cancelled: "Cancelada",
  draft: "Rascunho",
  ready: "Pronto para assinatura",
  signed: "Assinado",
  delivered: "Entregue",
  active: "Em acompanhamento",
  paused: "Pausado",
  closed: "Encerrado"
};
export function Consultations({ items, title }) {
  return (
    <section className="panel stack">
      <h2>{title}</h2>
      {items.length ? (
        items.map((a) => (
          <div className="clinic-row" key={a.id}>
            <div>
              <strong>
                {br(a.date)} · {a.startTime} às {a.endTime}
              </strong>
              <p>{a.professional}</p>
            </div>
            <span className="badge">{statuses[a.status]}</span>
            {a.meet?.startsWith("https://meet.google.com/") && (
              <a href={a.meet} target="_blank" rel="noreferrer" className="btn btn-text">
                Abrir Meet ↗
              </a>
            )}
          </div>
        ))
      ) : (
        <EmptyState title="Nenhuma consulta neste período." />
      )}
    </section>
  );
}
export async function download(url, name, body) {
  const file = await api(url, body, body ? "POST" : "GET", true);
  const href = URL.createObjectURL(file);
  Object.assign(document.createElement("a"), { href, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(href), 30000);
}
export function fileAsData(file) {
  return new Promise((resolve, reject) => {
    if (!file || file.size > 1450000) return reject(Error("Selecione uma imagem de até 1,4 MB."));
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(Error("Imagem inválida."));
    reader.readAsDataURL(file);
  });
}
