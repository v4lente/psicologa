import { Link, useSearchParams } from "react-router-dom";
import { ReportFields, ReportPreview } from "../platform/ReportFields";
import { api as request, br } from "../platform/shared";
import { useEffect, useMemo, useState } from "react";
import { FileCheck, Plus, RefreshCw, ArrowLeft } from "lucide-react";
import { EmptyState, Loading, Notice } from "../../ui/DesignSystem";
import { ProfessionalLayout } from "../workspace/ProfessionalLayout";
import { useAuth } from "../../context/AuthContext";
import { clinicalApi } from "./clinicalApi";
import "./professional.css";

const states = {
  draft: "Rascunho",
  ready: "Pronto para assinatura",
  signed: "Assinado (conferência registrada)",
  delivered: "Entregue"
};
const events = {
  create: "Caso criado",
  edit: "Rascunho salvo",
  finalize: "Versão finalizada",
  signature_reviewed: "Conferência da assinatura registrada",
  receipt_reviewed: "Comprovante de entrega registrado",
  revise: "Nova versão aberta",
  download_original: "PDF original baixado",
  download_assinado: "PDF assinado baixado",
  download_recibo: "Comprovante baixado"
};
const fields = [
  ["identification", "Identificação"],
  ["demand", "Descrição da demanda"],
  ["procedure", "Procedimento"],
  ["analysis", "Análise"],
  ["conclusion", "Conclusão"],
  ["references", "Referências"]
];
const empty = { label: "", city: "", ...Object.fromEntries(fields.map(([key]) => [key, ""])) };

function AttachmentForm({ kind, busy, onUpload }) {
  const [file, setFile] = useState(null);
  const [checked, setChecked] = useState(false);
  const sign = kind === "assinado";
  return (
    <form
      className="panel stack pro-section"
      onSubmit={(event) => {
        event.preventDefault();
        if (file && checked) onUpload(kind, file);
      }}
    >
      <h2>{sign ? "Importar laudo assinado" : "Registrar comprovante de entrega"}</h2>
      {sign && (
        <p>
          Baixe o PDF original, assine no portal{" "}
          <a
            href="https://www.gov.br/governodigital/pt-br/identidade/assinatura-eletronica"
            target="_blank"
            rel="noreferrer"
          >
            gov.br
          </a>{" "}
          ou com certificado aceito pelo destinatário e confira em{" "}
          <a href="https://validar.iti.gov.br" target="_blank" rel="noreferrer">
            VALIDAR (ITI)
          </a>
          . Esta área registra sua conferência, sem validar a assinatura automaticamente.
        </p>
      )}
      <label>
        Arquivo PDF (até 3 MiB)
        <input
          type="file"
          accept="application/pdf,.pdf"
          required
          disabled={busy}
          onChange={(event) => setFile(event.target.files[0])}
        />
      </label>
      <label className="checkbox-row">
        <input
          type="checkbox"
          required
          checked={checked}
          disabled={busy}
          onChange={(event) => setChecked(event.target.checked)}
        />
        {sign
          ? "Conferi a integridade, a autoria, a versão e a finalidade deste PDF assinado."
          : "Conferi que este comprovante é do destinatário autorizado e corresponde a esta versão."}
      </label>
      <button className="btn btn-primary" type="submit" disabled={busy || !file || !checked}>
        {sign ? "Guardar PDF assinado" : "Registrar entrega"}
      </button>
    </form>
  );
}

export function ClinicalCasesPage() {
  const { token, features } = useAuth();
  const [params, setParams] = useSearchParams();
  const caseId = params.get("case");
  useEffect(() => {
    if (features.platform && caseId) run(() => open(caseId));
  }, [caseId]);
  const api = useMemo(() => clinicalApi(token), [token]);
  const [cases, setCases] = useState(null);
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState(empty);
  const [label, setLabel] = useState("");
  const [history, setHistory] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const dirty = selected?.status === "draft" && JSON.stringify(form) !== JSON.stringify(selected.report);
  useEffect(() => {
    document.title = "Pendências | Área profissional";
    let active = true;
    setCases(null);
    api.list().then(
      (value) => {
        if (active) setCases(value);
      },
      (err) => {
        if (active) setError(err.message);
      }
    );
    return () => {
      active = false;
    };
  }, [api]);

  async function run(work, success) {
    setError("");
    setNotice("");
    setBusy(true);
    try {
      await work();
      if (success) setNotice(success);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  async function open(id) {
    const data = await api.open(id);
    setSelected(data);
    setForm(data.report);
  }
  async function refresh() {
    setCases(await api.list());
  }
  function closeCase() {
    if (dirty && !window.confirm("Descartar as alterações não salvas?")) return;
    if (caseId) setParams({}, { replace: true });
    setSelected(null);
    setForm(empty);
    setError("");
    setNotice("");
  }
  async function download(version, kind) {
    const file = await api.pdf(selected.id, version, kind);
    const url = URL.createObjectURL(file);
    const link = Object.assign(document.createElement("a"), {
      href: url,
      download: `laudo-v${version}-${kind}.pdf`
    });
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const visible = (cases || []).filter((item) => history || item.status !== "delivered");

  return (
    <ProfessionalLayout clinical>
      <main className="container workspace-body professional" id="workspace" tabIndex={-1}>
        <Notice type="success">{notice}</Notice>
        <Notice>{error}</Notice>
        {!selected && (
          <>
            <p className="overline">Área profissional · Laudos</p>
            <h1>{history ? "Histórico de casos" : "Pendências"}</h1>
            <div className="actions case-filters">
              <button
                type="button"
                className="btn btn-ghost"
                aria-pressed={!history}
                onClick={() => setHistory(false)}
              >
                Pendências
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                aria-pressed={history}
                onClick={() => setHistory(true)}
              >
                Todos os casos
              </button>
              <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => run(refresh)}>
                <RefreshCw /> Atualizar
              </button>
            </div>
            {!cases && !error && <Loading>Carregando casos…</Loading>}
            {cases && (
              <>
                {visible.length === 0 && (
                  <EmptyState
                    icon={FileCheck}
                    title={history ? "Nenhum caso cadastrado." : "Nenhum laudo pendente."}
                  />
                )}
                <div className="pro-case-list">
                  {visible.map(({ id, label: itemLabel, status, version }) => (
                    <button
                      className="btn btn-ghost"
                      key={id}
                      disabled={busy}
                      onClick={() => run(() => open(id))}
                    >
                      <strong>{itemLabel}</strong>
                      <span className="badge">
                        {states[status]} · v{version}
                      </span>
                    </button>
                  ))}
                </div>
                {cases.length === 100 && <p>Exibindo os 100 casos atualizados mais recentemente.</p>}
                {features.platform ? (
                  <Link className="btn btn-primary" to="/profissional/pacientes">
                    Novo laudo pela ficha do paciente
                  </Link>
                ) : (
                  <form
                    className="panel stack pro-section"
                    onSubmit={(event) => {
                      event.preventDefault();
                      run(async () => {
                        const { id } = await api.create({ ...empty, label });
                        setLabel("");
                        await open(id);
                        await refresh();
                      }, "Rascunho criado.");
                    }}
                  >
                    <h2>Novo caso</h2>
                    <label>
                      Referência interna (evite o nome completo)
                      <input
                        value={label}
                        required
                        minLength={2}
                        maxLength={100}
                        onChange={(event) => setLabel(event.target.value)}
                      />
                    </label>
                    <button className="btn btn-primary" type="submit" disabled={busy}>
                      <Plus /> Criar rascunho
                    </button>
                  </form>
                )}
              </>
            )}
          </>
        )}
        {selected && (
          <>
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={closeCase}>
              <ArrowLeft /> Voltar aos casos
            </button>
            <div className="pro-topline">
              <h1>{selected.report.label}</h1>
              <span className="badge">
                {states[selected.status]} · v{selected.version}
              </span>
            </div>
            {selected.patient && (
              <Link to={"/profissional/pacientes/" + selected.patient.id}>
                {selected.patient.name} · {br(selected.patient.birth)} → Ficha do paciente
              </Link>
            )}
            {selected.patient?.archived && (
              <p className="muted">Acompanhamento arquivado. Laudo disponível para consulta.</p>
            )}
            <div className="pro-editor">
              {selected.status === "draft" && !selected.patient?.archived ? (
                <form
                  className="panel stack"
                  onSubmit={(event) => {
                    event.preventDefault();
                    run(async () => {
                      const saved = await api.save(selected.id, {
                        version: selected.version,
                        revision: selected.revision,
                        report: form
                      });
                      setSelected({ ...selected, revision: saved.revision, report: form });
                      await refresh();
                    }, "Rascunho salvo.");
                  }}
                >
                  <h2>Editor do laudo</h2>
                  <label>
                    Referência interna
                    <input
                      value={form.label}
                      required
                      minLength={2}
                      maxLength={100}
                      onChange={(event) => setForm({ ...form, label: event.target.value })}
                    />
                  </label>
                  <label>
                    Local de emissão
                    <input
                      value={form.city}
                      maxLength={120}
                      onChange={(event) => setForm({ ...form, city: event.target.value })}
                    />
                  </label>
                  {selected.model && <ReportFields model={selected.model} form={form} setForm={setForm} />}
                  {fields.map(([id, text]) => (
                    <label key={id}>
                      {text}
                      <textarea
                        value={form[id]}
                        rows={3}
                        maxLength={10000}
                        onChange={(event) => setForm({ ...form, [id]: event.target.value })}
                      />
                    </label>
                  ))}
                  <div className="actions">
                    <button className="btn btn-primary" type="submit" disabled={busy}>
                      Salvar rascunho
                    </button>
                    <button
                      className="btn btn-ghost"
                      type="button"
                      disabled={busy || dirty}
                      onClick={() =>
                        run(async () => {
                          await api.finalize(selected.id, {
                            version: selected.version,
                            revision: selected.revision
                          });
                          await open(selected.id);
                          await refresh();
                        }, "PDF final pronto para assinatura.")
                      }
                    >
                      Finalizar PDF
                    </button>
                  </div>
                  {dirty && <p>Salve o rascunho antes de finalizar o PDF.</p>}
                </form>
              ) : selected.status !== "draft" ? (
                <div className="panel stack">
                  <h2>Versão fechada</h2>
                  <p>
                    O texto não muda após a exportação final. Para editar, crie outra versão sem sobrescrever
                    esta.
                  </p>
                  <div className="actions">
                    <button
                      className="btn btn-primary"
                      type="button"
                      disabled={busy}
                      onClick={() => run(() => download(selected.version, "original"))}
                    >
                      Baixar PDF original
                    </button>
                    <button
                      className="btn btn-ghost"
                      type="button"
                      disabled={busy || selected.patient?.archived}
                      onClick={() =>
                        run(async () => {
                          await api.revise(selected.id, {
                            version: selected.version,
                            revision: selected.revision
                          });
                          await open(selected.id);
                          await refresh();
                        }, "Nova versão criada.")
                      }
                    >
                      Criar nova versão
                    </button>
                  </div>
                </div>
              ) : null}
              <article className="panel pro-paper" aria-label="Prévia do laudo">
                <p className="overline">
                  {selected.status === "draft" ? "Prévia · não assinada" : "Conteúdo da versão fechada"}
                </p>
                <h2>Laudo Psicológico</h2>
                <p>
                  {selected.author.author} · CRP {selected.author.crp}
                </p>
                {features.platform && selected.status === "draft" && (
                  <ReportPreview id={selected.id} run={run} busy={busy} form={form} />
                )}
                {!selected.model &&
                  fields.map(([id, text]) => (
                    <section key={id}>
                      <h3>{text}</h3>
                      <p>{form[id] || "A preencher"}</p>
                    </section>
                  ))}
                {form.city && <p>{form.city}</p>}
              </article>
            </div>
            {!selected.patient?.archived && ["ready", "signed"].includes(selected.status) && (
              <AttachmentForm
                key={`${selected.id}-${selected.version}-${selected.status}`}
                kind={selected.status === "ready" ? "assinado" : "recibo"}
                busy={busy}
                onUpload={(kind, file) =>
                  run(async () => {
                    if (file.size > 3 * 1024 * 1024) throw new Error("Envie um PDF de até 3 MiB.");
                    await api.upload(selected.id, selected.version, selected.revision, kind, file);
                    await open(selected.id);
                    await refresh();
                  }, "Arquivo arquivado e estado atualizado.")
                }
              />
            )}
            <section className="panel stack pro-section" aria-label="Histórico das versões">
              <h2>Versões</h2>
              {selected.versions.map(({ version, status, released }) => (
                <div key={version} className="pro-version">
                  <strong>Versão {version}</strong> · {states[status]}
                  <div className="actions">
                    {status !== "draft" && (
                      <button
                        className="btn btn-ghost"
                        disabled={busy}
                        onClick={() => run(() => download(version, "original"))}
                      >
                        PDF original
                      </button>
                    )}
                    {["signed", "delivered"].includes(status) && (
                      <button
                        className="btn btn-ghost"
                        disabled={busy}
                        onClick={() => run(() => download(version, "assinado"))}
                      >
                        PDF assinado
                      </button>
                    )}
                    {features.portal && selected.patient && ["signed", "delivered"].includes(status) && (
                      <button
                        className="btn btn-ghost"
                        type="button"
                        disabled={busy || dirty || (selected.patient.archived && !released)}
                        onClick={() => {
                          const action = released ? "Revogar acesso" : "Liberar PDF assinado";
                          if (
                            window.confirm(
                              action +
                                " · versão " +
                                version +
                                " · " +
                                selected.patient.name +
                                " · " +
                                br(selected.patient.birth) +
                                "?"
                            )
                          )
                            run(
                              async () => {
                                await request(
                                  "/professional/cases/" + selected.id + "/" + version + "/release",
                                  { release: !released, confirmed: true, patientId: selected.patient.id }
                                );
                                await open(selected.id);
                              },
                              released ? "Acesso revogado." : "Versão disponível no portal do paciente."
                            );
                        }}
                      >
                        {released ? "Revogar acesso" : "Liberar para o paciente"}
                      </button>
                    )}
                    {status === "delivered" && (
                      <button
                        className="btn btn-ghost"
                        disabled={busy}
                        onClick={() => run(() => download(version, "recibo"))}
                      >
                        Comprovante
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </section>
            <section className="panel stack pro-section" aria-label="Atividade do caso">
              <h2>Atividade recente</h2>
              {!selected.events.length && <p className="muted">Sem atividade recente.</p>}
              <ul>
                {selected.events.map((item, i) => (
                  <li key={i}>
                    {events[item.action] || item.action} · v{item.version} ·{" "}
                    {new Date(item.occurredAt).toLocaleString("pt-BR")}
                  </li>
                ))}
              </ul>
            </section>
          </>
        )}
      </main>
    </ProfessionalLayout>
  );
}
