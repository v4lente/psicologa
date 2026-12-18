import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import test, { after, before } from "node:test";
import { chromium } from "playwright";

const base = process.env.QA_URL || "http://127.0.0.1:5173";
const area = "/profissional/area";
const api = "/api/professional/workspace";
const patientId = "b647ea0b-1311-4d78-9459-9ce7c7769834";
const day = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" }).format(new Date());
const user = { id: "1", roles: ["professional", "admin"], name: "Profissional fictícia" };
const patient = { id: patientId, birth: "1990-01-02", name: "Paciente fictício", since: "2024-01-02", status: "Em acompanhamento" };
let browser;

before(async () => { browser = await chromium.launch({ headless: process.env.QA_HEADED !== "1" }); });
after(() => browser?.close());

async function fixture(t, { width = 1280 } = {}) {
  const context = await browser.newContext({ viewport: { width, height: 850 } });
  t.after(() => context.close());
  const records = new Map();
  const state = { records, failure: null, pause: null };
  const appointments = [
    { id: "1", patientId, date: day, time: "10:00", minutes: 50, mode: "Presencial", status: "inSession", startedAt: Date.now() },
    { id: "2", patientId, date: day, time: "09:00", minutes: 50, mode: "Presencial", status: "completed", startedAt: Date.now() - 3600000 }
  ];
  await context.route("**/api/**", async (route) => {
    const req = route.request();
    const { pathname } = new URL(req.url());
    if (!pathname.startsWith("/api/")) return route.continue();
    const send = (json, status = 200) => route.fulfill({ json, status });
    if (pathname === "/api/auth/session") return send({ features: { platform: true, workspace: true, portal: true }, user });
    if (pathname.startsWith(api + "/progress/") && req.method() === "PUT") {
      if (state.pause) await state.pause;
      if (state.failure === "offline") return route.abort("internetdisconnected");
      if (state.failure === 401) return send({ error: "Sessão expirada" }, 401);
      const next = req.postDataJSON();
      const current = records.get(next.id);
      if (current?.finalized || (current?.revision || 0) !== next.revision) return send({ error: "Conflito" }, 409);
      const revision = next.revision + 1;
      records.set(next.id, { ...next, revision, created: day, finalizedOn: next.finalized ? Date.now() : null });
      return send({ id: next.id, revision });
    }
    if (pathname === api + "/templates") return send({ templates: [] });
    if (pathname.endsWith("/notes")) return send({ body: null, revision: 0 });
    if (pathname === api + "/patients") return send({ items: [], hasNext: false });
    if (pathname.startsWith(api)) return send({ day, appointments, patients: [patient], progress: [...records.values()] });
    return send({}, 404);
  });
  const page = await context.newPage();
  page.setDefaultTimeout(5500);
  return { page, state, context };
}

const field = (page) => page.getByRole("textbox", { name: "Objetivo da sessão" });
const leaveDialog = (page) => page.getByRole("dialog", { name: "Alterações não salvas" });
const write = async (page, id = "1") => {
  await page.goto(base + area + "/atendimento/" + id);
  if (id === "1") await page.getByRole("button", { name: "Evolução", exact: true }).click();
  await field(page).waitFor();
};

test("atendimento em andamento exige decisão para sair e mantém a versão escolhida", async (t) => {
  const { page } = await fixture(t);
  const editorDownloads = [];
  page.on("request", (req) => {
    if (/\/Editor(?:\.jsx|-[\w-]+\.js)(?:\?|$)/.test(req.url())) editorDownloads.push(req.url());
  });
  await page.goto(base + area + "/agenda?data=" + day + "&vista=day");
  await page.getByRole("heading", { name: "Agenda", exact: true }).waitFor();
  assert.equal(editorDownloads.length, 0);
  await page.getByRole("link", { name: "Retomar atendimento" }).click();
  await page.getByRole("button", { name: "Evolução", exact: true }).click();
  await field(page).fill("Versão A");
  await page.getByRole("button", { name: "Salvar rascunho" }).click();
  await page.getByText("Salvo", { exact: true }).waitFor();
  await field(page).fill("Versão B");
  await page.getByText("Alterações não salvas", { exact: true }).waitFor();
  await page.evaluate(() => history.back());
  await leaveDialog(page).waitFor();
  assert.equal(await page.evaluate(() => document.activeElement.textContent), "Continuar editando");
  if (process.env.QA_ARTIFACTS) {
    await mkdir(process.env.QA_ARTIFACTS, { recursive: true });
    await page.screenshot({ path: path.join(process.env.QA_ARTIFACTS, "evolucao-saida.png") });
  }
  await page.keyboard.press("Escape");
  await leaveDialog(page).waitFor({ state: "hidden" });
  assert.equal(await field(page).inputValue(), "Versão B");
  await page.getByRole("link", { name: "Ficha completa" }).click();
  await leaveDialog(page).getByRole("button", { name: "Salvar e sair" }).click();
  await page.waitForURL("**/pacientes/" + patientId);
  await write(page);
  assert.equal(await field(page).inputValue(), "Versão B");
  await field(page).fill("Versão C");
  await page.locator("main").getByRole("link", { name: "Agenda" }).click();
  await leaveDialog(page).getByRole("button", { name: "Descartar alterações" }).click();
  await page.getByRole("dialog", { name: "Descartar alterações?" }).getByRole("button", { name: "Confirmar descarte" }).click();
  await page.waitForURL("**/agenda");
  await write(page);
  assert.equal(await field(page).inputValue(), "Versão B");
});

test("consulta concluída protege edições durante atraso, falhas e conflito entre abas", async (t) => {
  const { page, state, context } = await fixture(t);
  await write(page, "2");
  let release;
  state.pause = new Promise((resolve) => { release = resolve; });
  const started = page.waitForRequest((req) => req.method() === "PUT" && req.url().includes("/progress/"));
  await field(page).fill("Texto inicial");
  await page.getByRole("button", { name: "Salvar rascunho" }).click();
  await started;
  await field(page).fill("Texto novo");
  state.pause = null;
  release();
  await page.getByText("Alterações não salvas", { exact: true }).waitFor();
  assert.equal(await field(page).inputValue(), "Texto novo");
  const dialog = page.waitForEvent("dialog");
  const reload = page.evaluate(() => location.reload()).catch(() => {});
  const reloadWarning = await dialog;
  assert.equal(reloadWarning.type(), "beforeunload");
  await reloadWarning.dismiss();
  await reload;

  state.failure = "offline";
  await page.getByRole("button", { name: "Salvar rascunho" }).click();
  await page.getByText("Falha ao salvar", { exact: true }).waitFor();
  assert.equal(await field(page).inputValue(), "Texto novo");
  state.failure = 401;
  await page.getByRole("button", { name: "Salvar rascunho" }).click();
  await page.getByRole("link", { name: /Entrar em outra aba/ }).waitFor();
  assert.equal(await field(page).inputValue(), "Texto novo");

  state.failure = null;
  const other = await context.newPage();
  await write(other, "2");
  await field(other).fill("Edição da outra aba");
  await other.getByRole("button", { name: "Salvar rascunho" }).click();
  await other.getByText("Salvo", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Salvar rascunho" }).click();
  await page.getByText("Conflito", { exact: true }).waitFor();
  assert.equal(await field(page).inputValue(), "Texto novo");
  await page.getByRole("button", { name: "Consultar versão gravada" }).click();
  await page.getByText("Edição da outra aba", { exact: true }).waitFor();
  assert.equal([...state.records.values()][0].fields[0].text, "Edição da outra aba");
});

test("evolução avulsa mantém texto rico quando o diálogo é fechado", async (t) => {
  const { page, state } = await fixture(t, { width: 390 });
  await page.goto(base + area + "/pacientes/" + patientId + "/prontuario");
  await page.getByRole("button", { name: "Evolução avulsa" }).click();
  const standalone = page.getByRole("dialog", { name: "Evolução avulsa" });
  await standalone.getByLabel("Contexto").fill("Contato fictício");
  await standalone.getByLabel("Modelo de evolução").selectOption("free");
  const editor = standalone.getByRole("textbox", { name: "Registro clínico" });
  await editor.fill("Texto rico fictício");
  await standalone.getByRole("button", { name: "Fechar" }).click();
  await leaveDialog(page).getByRole("button", { name: "Continuar editando" }).click();
  assert.equal(await editor.textContent(), "Texto rico fictício");
  await standalone.getByRole("button", { name: "Fechar" }).click();
  await leaveDialog(page).getByRole("button", { name: "Salvar e sair" }).click();
  await standalone.waitFor({ state: "hidden" });
  assert.equal([...state.records.values()][0].rich.content[0].content[0].text, "Texto rico fictício");
});

test("falha ao carregar anotações preserva o rascunho de evolução", async (t) => {
  const { page } = await fixture(t);
  await page.route("**/Editor*", (route) => route.abort("internetdisconnected"));
  await write(page, "2");
  await field(page).fill("Texto após a consulta");
  await page.getByRole("button", { name: "Anotações", exact: true }).click();
  await page.getByText(/Não foi possível abrir o editor/).waitFor();
  await page.getByRole("button", { name: "Evolução", exact: true }).click();
  assert.equal(await field(page).inputValue(), "Texto após a consulta");
  await page.getByRole("button", { name: "Salvar rascunho" }).click();
  await page.getByText("Salvo", { exact: true }).waitFor();
});
