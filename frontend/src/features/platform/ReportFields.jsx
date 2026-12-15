import { lazy, Suspense, useEffect, useState } from "react";
import { Button, api } from "./shared";
import "./platform.css";
const Editor = lazy(() => import("./Editor"));
export function ReportFields({ model, form, setForm }) {
  return (
    <>
      <h3>
        {model.name} · v{model.version}
      </h3>
      {model.fields.map((f) => {
        const v = form.values[f.key],
          change = (value) => setForm((prev) => ({ ...prev, values: { ...prev.values, [f.key]: value } })),
          label = f.label + (f.required ? " *" : "");
        const props = { value: v || "", onChange: (e) => change(e.target.value) };
        return (
          <div key={f.key}>
            {f.type === "rich" ? (
              <Suspense fallback="Abrindo editor…">
                <strong>{label}</strong>
                <Editor label={f.label} content={v} onChange={change} />
              </Suspense>
            ) : (
              <label>
                {label}
                {f.type === "long" ? (
                  <textarea rows={4} {...props} />
                ) : ["choice", "multiple"].includes(f.type) ? (
                  <select
                    multiple={f.type === "multiple"}
                    value={v || (f.type === "multiple" ? [] : "")}
                    onChange={(e) =>
                      change(
                        f.type === "multiple"
                          ? Array.from(e.target.selectedOptions, (x) => x.value)
                          : e.target.value
                      )
                    }
                  >
                    {f.type === "choice" && <option value="">Selecione</option>}
                    {f.options.map((o) => (
                      <option key={o}>{o}</option>
                    ))}
                  </select>
                ) : (
                  <input type={f.type} step={f.type === "number" ? "any" : undefined} {...props} />
                )}
              </label>
            )}
            <small>{f.help}</small>
          </div>
        );
      })}
      <p>
        Campos com * são obrigatórios para finalizar. Use as seções a seguir para complementar o texto do
        modelo.
      </p>
    </>
  );
}
export function ReportPreview({ id, form, run, busy }) {
  const [url, set] = useState("");
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url]
  );
  useEffect(() => set(""), [form]);
  return (
    <div className="stack">
      <Button
        disabled={busy}
        onClick={() =>
          run(async () => {
            const file = await api("/professional/cases/" + id + "/preview", form, "POST", true);
            set(URL.createObjectURL(file));
          })
        }
      >
        Gerar prévia em A4
      </Button>
      {url && (
        <>
          <a href={url} download="previa-rascunho.pdf">
            Baixar prévia
          </a>
          <iframe className="clinic-preview" title="Prévia em A4" src={url} />
        </>
      )}
    </div>
  );
}
