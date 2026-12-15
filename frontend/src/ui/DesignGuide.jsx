import { useState } from "react";
import { Check, RotateCcw } from "lucide-react";
import { Brand, DateField, EmptyState, Loading, Notice } from "./DesignSystem";
import "./guide.css";

const colors = [
  ["plum", "Títulos"],
  ["berry", "Ações"],
  ["leaf", "Confirmação"],
  ["danger", "Erro"],
  ["ink", "Texto"],
  ["muted", "Apoio"],
  ["paper", "Fundo público"],
  ["canvas", "Painel"],
  ["surface", "Superfície"],
  ["blush", "Seleção"],
  ["lavender", "Seção"],
  ["mint", "Sucesso"]
];

export default function DesignGuide() {
  const [date, setDate] = useState("");
  const [saved, setSaved] = useState(false);
  const [state, setState] = useState("empty");
  return (
    <>
      <header className="site-header">
        <div className="container header-inner">
          <Brand />
          <span className="badge">Desenvolvimento</span>
        </div>
      </header>
      <main className="container workspace-body stack guide">
        <p className="overline">Thais Coletto · Identidade visual</p>
        <h1>
          Design <em>system</em>
        </h1>
        <section className="panel stack">
          <h2>Paleta</h2>
          <div className="swatches">
            {colors.map(([name, use]) => (
              <div key={name}>
                <div style={{ backgroundColor: `var(--${name})` }} />
                <strong>{use}</strong>
                <small>
                  --{name} ·{" "}
                  {getComputedStyle(document.documentElement)
                    .getPropertyValue("--" + name)
                    .trim()}
                </small>
              </div>
            ))}
          </div>
        </section>
        <section className="panel stack">
          <h2>Tipografia</h2>
          <p className="overline">Manrope · identificação de seção</p>
          <h3>
            Playfair Display para títulos e <em>destaques</em>
          </h3>
          <p>Manrope para textos, campos de formulário e botões.</p>
          <small>Texto de apoio para datas e informações complementares.</small>
        </section>
        <section className="panel stack">
          <h2>Formulários e ações</h2>
          <p className="muted">Preencha uma data para testar as ações. Os dados ficam somente nesta tela.</p>
          <form
            className="stack"
            onSubmit={(event) => {
              event.preventDefault();
              setSaved(true);
            }}
            onReset={() => {
              setDate("");
              setSaved(false);
            }}
          >
            <div className="admin-form">
              <DateField
                label="Data da consulta"
                value={date}
                onChange={(event) => {
                  setDate(event.target.value);
                  setSaved(false);
                }}
              />
              <label>
                Período
                <select onChange={() => setSaved(false)}>
                  <option>Manhã</option>
                  <option>Tarde</option>
                </select>
              </label>
            </div>
            <div className="actions">
              <button type="submit" className="btn btn-primary" disabled={!date || saved}>
                <Check /> Salvar
              </button>
              <button type="reset" className="btn btn-ghost">
                <RotateCcw /> Limpar
              </button>
            </div>
            {saved && <Notice type="success">Exemplo salvo nesta tela.</Notice>}
          </form>
        </section>
        <section className="panel stack">
          <h2>Estados e mensagens</h2>
          <div className="actions">
            {[
              ["empty", "Vazio"],
              ["loading", "Carregando"],
              ["success", "Sucesso"],
              ["error", "Erro"]
            ].map(([id, label]) => (
              <button
                type="button"
                key={id}
                className="btn btn-ghost"
                aria-pressed={state === id}
                onClick={() => setState(id)}
              >
                {label}
              </button>
            ))}
          </div>
          {state === "empty" && (
            <EmptyState title="Nenhuma consulta nesta data">
              <p>Escolha outra data na agenda.</p>
            </EmptyState>
          )}
          {state === "loading" && <Loading />}
          {state === "success" && <Notice type="success">Agendamento registrado.</Notice>}
          {state === "error" && (
            <Notice>Esse horário não está mais disponível. Escolha outro horário.</Notice>
          )}
        </section>
      </main>
    </>
  );
}
