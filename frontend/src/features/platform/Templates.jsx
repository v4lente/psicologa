import { useState } from "react";
import { EmptyState } from "../../ui/DesignSystem";
import RichEditor from "./RichEditor";
import { api, Button, download, fileAsData, useRequest } from "./shared";
const sections = {
  header: "Cabeçalho",
  identification: "Identificação",
  demand: "Descrição da demanda",
  procedure: "Procedimento",
  analysis: "Análise",
  conclusion: "Conclusão",
  references: "Referências",
  footer: "Rodapé"
};
const blank = () => ({
  name: "",
  category: "Laudo psicológico",
  description: "",
  fields: [],
  sections: Object.fromEntries(
    Object.keys(sections).map((k) => [
      k,
      {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content:
              k === "identification"
                ? [
                    { type: "variable", attrs: { key: "paciente.nome" } },
                    { type: "text", text: ", " },
                    { type: "variable", attrs: { key: "paciente.idade" } },
                    { type: "text", text: " anos." }
                  ]
                : []
          }
        ]
      }
    ])
  )
});
const types = {
  text: "Texto curto",
  long: "Texto longo",
  rich: "Texto formatado",
  number: "Número",
  date: "Data",
  choice: "Escolha única",
  multiple: "Seleção múltipla"
};
function Fields({ list, set }) {
  const [error, fail] = useState("");
  return (
    <details className="clinic-fields">
      <summary>Campos personalizados ({list.length})</summary>
      <p>
        Crie o campo e use “Inserir campo” na seção desejada. Remova as referências no texto antes de excluir
        o campo.
      </p>
      {list.map((f) => (
        <div className="clinic-row" key={f.key}>
          <p>
            {f.key} · {f.label} · {types[f.type]} {f.required ? " · Obrigatório" : ""}
          </p>
          <Button onClick={() => set(list.filter((x) => x !== f))}>Excluir</Button>
        </div>
      ))}
      <form
        className="clinic-grid"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget,
            f = Object.fromEntries(new FormData(form));
          f.required = !!f.required;
          f.key = "campo." + f.key;
          f.options = f.options
            .split(",")
            .map((x) => x.trim())
            .filter(Boolean);
          if (list.some((x) => x.key === f.key)) return fail("Identificador já utilizado.");
          if (["choice", "multiple"].includes(f.type) && !f.options.length) return fail("Informe as opções.");
          set([...list, f]);
          form.reset();
          fail("");
        }}
      >
        <label>
          Identificador
          <input required name="key" pattern="[a-z][a-z0-9_]{0,40}" placeholder="motivo" />
        </label>
        <label>
          Nome do campo
          <input required name="label" placeholder="Motivo da avaliação" />
        </label>
        <label>
          Tipo
          <select name="type">
            {Object.entries(types).map(([k, t]) => (
              <option key={k} value={k}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <label>
          Ajuda
          <input name="help" />
        </label>
        <label>
          Opções separadas por vírgula
          <input name="options" />
        </label>
        <label className="checkbox-row">
          <input type="checkbox" name="required" />
          Obrigatório
        </label>
        <Button type="submit">Adicionar campo</Button>
        {error && <p role="alert">{error}</p>}
      </form>
    </details>
  );
}
export default function Templates({ admin }) {
  const base = admin ? "/admin/templates" : "/professional/templates";
  const { data, run, refresh, feedback, busy } = useRequest(base),
    team = useRequest(admin ? "/admin/professionals" : null);
  const [record, select] = useState(null),
    [body, set] = useState(null),
    [section, choose] = useState("identification"),
    [dirty, change] = useState(false);
  const [audience, share] = useState("selected"),
    [owners, allow] = useState([]);
  function edit(patch) {
    set((prev) => ({ ...prev, ...patch }));
    change(true);
  }
  function start(t) {
    select(t);
    set(t?.body || blank());
    choose("identification");
    share(t?.audience || "selected");
    allow(t?.owners || []);
    change(false);
  }
  const discard = () => !dirty || window.confirm("Descartar alterações não salvas?");
  async function open(id, version) {
    start(await api(base + "/" + id + (version ? "?version=" + version : "")));
  }
  function duplicate(t) {
    start(null);
    set({ ...t.body, name: "Cópia de " + t.body.name });
    change(true);
  }
  const url = base + "/" + record?.id;
  const actions = (
    <div className="actions">
      <Button
        primary
        disabled={busy || !body?.name}
        onClick={() =>
          run(async () => {
            const result = await api(
              record ? url : base,
              { ...body, version: record?.version },
              record ? "PUT" : "POST"
            );
            await open(result.id);
            await refresh();
          }, "Versão salva.")
        }
      >
        Salvar versão
      </Button>
      <Button
        disabled={busy}
        onClick={() =>
          run(() =>
            download(base + "/preview", "previa-ficticia.pdf", { ...body, name: body.name || "Prévia" })
          )
        }
      >
        Prévia A4 com dados fictícios
      </Button>
      <Button
        onClick={() => {
          if (discard()) set(null);
        }}
      >
        Voltar à biblioteca
      </Button>
    </div>
  );
  return (
    <>
      <div className="spread">
        <h1>{admin ? "Modelos globais" : "Meus modelos"}</h1>
        {!body && (
          <Button primary onClick={() => start(null)}>
            Criar modelo
          </Button>
        )}
      </div>
      {feedback}
      {!body ? (
        <>
          <p>
            {admin
              ? "Publique uma versão para toda a equipe ou selecione profissionais. Use apenas exemplos fictícios."
              : "Crie um modelo privado ou copie um modelo compartilhado. Para usá-lo, abra a ficha do paciente e escolha Laudos."}
          </p>
          {!admin && (
            <details className="panel">
              <summary>Meu logotipo</summary>
              <label>
                Imagem para novos laudos com o campo psicologo.logo
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => {
                    const f = e.target.files[0];
                    if (f)
                      run(
                        async () => api(base + "/logo", { src: await fileAsData(f) }),
                        "Logotipo atualizado."
                      );
                  }}
                />
              </label>
            </details>
          )}
          <section className="panel stack">
            {data?.length === 0 && <EmptyState title="Nenhum modelo disponível." />}
            {data?.map((t) => {
              const own = admin || t.scope === "private";
              return (
                <div className="clinic-row" key={t.id}>
                  <div>
                    <strong>
                      {t.name} · v{t.version}
                    </strong>
                    <p>
                      {t.category} ·{" "}
                      {t.archived
                        ? "Arquivado"
                        : admin
                          ? t.published
                            ? "Publicado v" + t.published
                            : "Rascunho"
                          : own
                            ? "Privado"
                            : "Compartilhado"}
                    </p>
                    <small>{t.description}</small>
                  </div>
                  <div className="actions">
                    {own && <Button onClick={() => run(() => open(t.id))}>Abrir</Button>}
                    <Button onClick={() => run(async () => duplicate(await api(base + "/" + t.id)))}>
                      {own ? "Duplicar" : "Criar cópia privada"}
                    </Button>
                    {own && !t.archived && (
                      <Button
                        onClick={() =>
                          window.confirm("Arquivar " + t.name + "?") &&
                          run(async () => {
                            await api(base + "/" + t.id + "/archive", {});
                            await refresh();
                          })
                        }
                      >
                        Arquivar
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </section>
        </>
      ) : (
        <>
          <section className="panel stack">
            {actions}
            <div className="clinic-grid">
              {[
                ["name", "Nome do modelo"],
                ["category", "Categoria"],
                ["description", "Descrição"]
              ].map(([k, label]) => (
                <label key={k}>
                  {label}
                  <input value={body[k]} onChange={(e) => edit({ [k]: e.target.value })} />
                </label>
              ))}
            </div>
            {record && (
              <div className="admin-form">
                <label>
                  Histórico de versões
                  <select
                    value={record.version}
                    onChange={(e) => {
                      const version = e.target.value;
                      if (discard()) run(() => open(record.id, version));
                    }}
                  >
                    {record.history.map((v) => (
                      <option key={v.version} value={v.version}>
                        v{v.version} · {new Date(v.created).toLocaleString("pt-BR")}
                      </option>
                    ))}
                  </select>
                </label>
                <Button onClick={() => duplicate({ body })}>Duplicar versão</Button>
              </div>
            )}
            <Fields list={body.fields} set={(fields) => edit({ fields })} />
            <div className="actions">
              {Object.entries(sections).map(([k, text]) => (
                <Button key={k} primary={section === k} onClick={() => choose(k)}>
                  {text}
                </Button>
              ))}
            </div>
            <h2>{sections[section]}</h2>
            <RichEditor
              key={section + record?.version}
              label={sections[section]}
              fields={body.fields}
              content={body.sections[section]}
              onChange={(v) => edit({ sections: { ...body.sections, [section]: v } })}
            />
            <small>
              Use imagens PNG, JPEG ou WebP de até 1,4 MB cada. Mantenha o cabeçalho e o rodapé curtos.
              Confira as margens na prévia.
            </small>
          </section>
          {record && admin && (
            <section className="panel stack">
              <h2>Compartilhar versão {record.version}</h2>
              <label>
                Destinatários
                <select value={audience} onChange={(e) => share(e.target.value)}>
                  <option value="selected">Profissionais selecionados</option>
                  <option value="all">Todos os profissionais</option>
                </select>
              </label>
              {team.feedback}
              {audience === "selected" &&
                team.data?.map((p) => (
                  <label className="checkbox-row" key={p.id}>
                    <input
                      type="checkbox"
                      checked={owners.includes(p.id)}
                      onChange={(e) =>
                        allow(e.target.checked ? [...owners, p.id] : owners.filter((id) => id !== p.id))
                      }
                    />
                    {p.name} · {p.crp}
                  </label>
                ))}
              <div>
                <Button
                  primary
                  disabled={busy || dirty}
                  onClick={() =>
                    run(async () => {
                      await api(url + "/publish", { version: record.version, audience, owners });
                      await refresh();
                      await open(record.id, record.version);
                    }, "Versão publicada.")
                  }
                >
                  Publicar versão
                </Button>
              </div>
            </section>
          )}
        </>
      )}
    </>
  );
}
