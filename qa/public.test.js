import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import test, { after, before } from "node:test";
import { chromium } from "playwright";

const base = process.env.QA_URL || "http://127.0.0.1:5173";
const day = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" }).format(new Date());
const axePath = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const area = "/profissional/area";
const professional = { id: "1", roles: ["professional", "admin"], name: "Profissional fictícia" };
let browser;
before(async () => { browser = await chromium.launch({ headless: process.env.QA_HEADED !== "1" }); });
after(() => browser?.close());

async function open(t, handler, options = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, ...options });
  t.after(() => context.close());
  await context.route("**/api/**", (route) => {
    const url = new URL(route.request().url());
    if (!url.pathname.startsWith("/api/")) return route.continue();
    return handler(route, url, (json, status = 200) => route.fulfill({ json, status }));
  });
  const page = await context.newPage();
  page.setDefaultTimeout(7000);
  return page;
}
const calendar = { today: day, timeZone: "America/Sao_Paulo", availableDays: [day], nextAvailable: { date: day, startTime: "13:00" } };

test("agendamento valida campos, preserva contato e recupera uma resposta perdida", async (t) => {
  const calls = [];
  const page = await open(t, (route, url, send) => {
    if (url.pathname.endsWith("/booking-calendar")) return send(calendar);
    if (url.pathname.endsWith("/slots")) return send([{ startTime: "13:00", isAvailable: calls.length < 2 }, { startTime: "14:00", isAvailable: true }]);
    if (url.pathname === "/api/public/appointments") {
      const body = route.request().postDataJSON();
      calls.push(body);
      if (calls.length === 1) return send({ details: [{ path: ["phone"], message: "Confira o telefone informado." }] }, 422);
      if (calls.length === 2) return send({ error: "Horário indisponível" }, 409);
      if (calls.length === 3) return route.abort("internetdisconnected");
      return send({ id: 1, status: "scheduled", date: day, startTime: body.startTime }, 201);
    }
    return url.pathname.endsWith("/contents") ? send([]) : send({ features: {}, user: null });
  }, { timezoneId: "Pacific/Auckland", reducedMotion: "reduce" });
  await page.goto(base);
  await page.getByRole("button", { name: "Próximo horário disponível" }).click();
  const name = page.getByLabel("Nome completo");
  const phone = page.getByLabel("Telefone");
  const review = page.getByRole("button", { name: "Revisar agendamento" });
  const submit = page.getByRole("button", { name: "Enviar agendamento" });
  await name.fill("a".repeat(121));
  await page.getByLabel("E-mail").fill("pessoa@example.test");
  await phone.fill("51999999999");
  await review.click();
  await page.getByText("Use até 120 caracteres.", { exact: true }).waitFor();
  assert.equal(await page.evaluate(() => document.activeElement.name), "patientName");
  await name.fill("Pessoa fictícia");
  await review.click();
  await page.getByText(/às 13:00 \(horário de Brasília\)/).waitFor();
  assert.equal(calls.length, 0);
  await submit.click();
  await page.getByText("Confira o telefone informado.").waitFor();
  assert.equal(await page.evaluate(() => document.activeElement.name), "phone");
  assert.equal(await phone.inputValue(), "51999999999");
  await review.click();
  await submit.click();
  await page.getByText(/Esse horário não está mais disponível/).waitFor();
  await page.getByRole("button", { name: "14:00" }).click();
  assert.equal(await name.inputValue(), "Pessoa fictícia");
  await review.click();
  await submit.evaluate((button) => { button.click(); button.click(); });
  await page.getByText(/resultado do envio ainda é desconhecido/).waitFor();
  assert.equal(calls.length, 3);
  await page.getByRole("button", { name: "Conferir minha reserva" }).click();
  await page.getByText("A consulta aguarda confirmação.").waitFor();
  await page.getByText(/às 14:00 \(horário de Brasília\)/).waitFor();
  assert.deepEqual(calls[2], calls[3]);
  assert.equal(await page.getByRole("link", { name: /Google Meet/ }).count(), 0);
});

test("seis telas passam no axe e a navegação cabe em 320 e 390 px", async (t) => {
  const sample = [
    ["/", null], ["/admin/login", null], ["/paciente/laudos", { ...professional, roles: ["patient"] }],
    [area, professional], [area + "/agenda", professional], [area + "/pacientes", professional]
  ];
  for (const [pathname, user] of sample) await t.test(pathname, async (child) => {
    const page = await open(child, (route, url, send) => {
      if (url.pathname.endsWith("/auth/session")) return send({ features: { platform: true, workspace: true, portal: true }, user });
      if (url.pathname.endsWith("/booking-calendar")) return send(calendar);
      if (url.pathname.endsWith("/slots") || url.pathname.endsWith("/contents")) return send([]);
      if (url.pathname.endsWith("/workspace/patients")) return send({ items: [], hasNext: false });
      return send({ day, name: "Pessoa fictícia", appointments: [], reports: [], patients: [] });
    }, { reducedMotion: "reduce" });
    await page.goto(base + pathname);
    await page.getByRole("heading", { level: 1 }).waitFor();
    if (pathname.endsWith("/pacientes")) await page.getByRole("heading", { name: "Nenhum paciente encontrado." }).waitFor();
    await page.evaluate(await readFile(axePath, "utf8"));
    const violations = await page.evaluate(async () => (await axe.run()).violations.map(({ id, nodes }) => ({ id, targets: nodes.map(({ target }) => target) })));
    assert.deepEqual(violations, []);
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 844 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    if (pathname === area) {
      const navigation = page.getByRole("navigation", { name: "Área profissional" });
      for (const title of ["Meu dia", "Agenda", "Pacientes"]) await navigation.getByRole("link", { name: title }).waitFor();
      await page.getByText("Mais", { exact: true }).focus();
      await page.keyboard.press("Enter");
      await navigation.getByRole("link", { name: "Configurações" }).waitFor();
      await navigation.getByRole("link", { name: "Configurações" }).click();
      await page.getByRole("link", { name: "Minha conta" }).click();
      await page.getByRole("heading", { name: "Minha conta" }).waitFor();
      assert.match(await page.title(), /Minha conta/);
    }
  });
});
