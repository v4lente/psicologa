"""Chromium smoke with mocked HTTP data only. Run against Vite on http://localhost:5173."""
import json
import os
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

base = os.getenv("V2_URL", "http://localhost:5173")
state = {
    "id":"3e538089-2c8b-4a91-9193-88c71d5c2478", "version":1, "revision":1, "status":"draft",
    "report":dict(label="Caso fictício", city="", identification="", demand="", procedure="", analysis="", conclusion="", references=""),
    "author":{"author":"Nome fictício", "crp":"00/00000"}, "events":[]
}
bookings = []
exists = False
def handle(route):
    global exists
    req = route.request
    pathname = urlsplit(req.url).path
    if not pathname.startswith("/api/"):
        return route.continue_()
    path = pathname[4:]
    def out(obj=None, status=200):
        route.fulfill(status=status, content_type="application/json", body=json.dumps(obj) if obj is not None else "")
    if path == "/public/contents": return out([])
    if path == "/public/booking-calendar":
        return out(dict(today=today,timeZone="America/Sao_Paulo",availableDays=[today],nextAvailable=dict(date=today,startTime="13:00")))
    if path == "/public/slots":
        return out([dict(startTime="13:00",isAvailable=not bookings),dict(startTime="14:00",isAvailable=True)])
    if path == "/public/appointments":
        bookings.append(req.post_data_json)
        if len(bookings) == 1: return out({"error":"Horário indisponível"},409)
        return out({"id":1,"googleCalendarStatus":"not_configured","whatsappStatus":"not_configured"},201)
    if path == "/auth/session": return out({"features":{"platform":False,"clinical":True},"user":None})
    if path == "/auth/login": return out({"user":{"name":"Pessoa teste"},"token":"test-token"})
    if path == "/auth/me": return out({"user":{"name":"Pessoa teste"}})
    if path == "/admin/professional-preview":
        assert req.headers.get("authorization") == "Bearer test-token"
        fixture = Path(__file__).resolve().parents[1] / "backend/src/modules/clinical-documents/professional-preview.json"
        return out(json.loads(fixture.read_text(encoding="utf-8")))
    if path == "/admin/appointments": return out([])
    if path == "/admin/integrations/google/status": return out({"configured":False})
    if path == "/professional/cases":
        if req.method == "POST":
            exists = True
            state["report"] = req.post_data_json
            return out({"id":state["id"]},201)
        return out([{"id":state["id"],"status":state["status"],"version":1,"label":state["report"]["label"]}] if exists else [])
    if path == "/professional/cases/"+state["id"]:
        if req.method == "PUT":
            state["report"] = req.post_data_json["report"]; state["revision"] += 1
            return out({"revision":state["revision"]})
        return out({**state,"versions":[{"version":1,"status":state["status"]}]})
    if path.endswith("/finalize"):
        state["status"] = "ready"; state["revision"] += 1
        return out(status=204)
    if path.endswith("/pdf/original"):
        return route.fulfill(status=200, content_type="application/pdf", body=b"%PDF-1.4\n ... \n%%EOF")
    if "/attach/" in path:
        state["status"] = "signed" if path.endswith("/assinado") else "delivered"; state["revision"] += 1
        return out(status=204)
    return out({},404)

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ.get("CHROMIUM_BIN"), args=["--no-sandbox"])
    page = browser.new_page(viewport={"width":390,"height":844}, accept_downloads=True)
    today = page.evaluate("new Intl.DateTimeFormat('sv-SE', {timeZone: 'America/Sao_Paulo'}).format(new Date())")
    uncaught = []
    page.on("pageerror", lambda e: uncaught.append(str(e)))
    page.route("**/api/**", handle)
    page.goto(base)
    expect(page.get_by_role("link", name="Agendar", exact=True)).to_be_visible()
    assert page.locator("body").evaluate("e => e.scrollWidth") <= 390
    page.get_by_role("button", name="13:00").click()
    page.get_by_label("Nome completo").fill("Pessoa Fictícia")
    page.get_by_label("E-mail").fill("ficticia@example.test")
    page.get_by_label("Telefone").fill("51999999999")
    page.get_by_role("button", name="Revisar agendamento").click()
    assert bookings == []
    page.get_by_role("button", name="Enviar agendamento").click()
    expect(page.get_by_text("Esse horário não está mais disponível",exact=False)).to_be_visible()
    page.get_by_role("button", name="14:00").click()
    expect(page.get_by_label("Nome completo")).to_have_value("Pessoa Fictícia")
    page.get_by_role("button", name="Revisar agendamento").click()
    page.get_by_role("button", name="Enviar agendamento").click()
    expect(page.get_by_text("Agendamento registrado.")).to_be_visible()
    assert all("notes" not in b for b in bookings)
    expect(page.locator('a[href="/para-psicologos"]')).to_have_count(0)
    page.goto(base+"/para-psicologos")
    expect(page).to_have_url(base+"/admin/login")
    expect(page.get_by_text("Amostra fictícia", exact=False)).to_have_count(0)
    page.get_by_label("E-mail").fill("profissional@example.test")
    page.get_by_label("Senha").fill("apenas-um-teste")
    page.get_by_role("button", name="Entrar").click()
    expect(page).to_have_url(base+"/profissional/laudos")
    expect(page.get_by_role("heading", name="Pendências")).to_be_visible()
    page.get_by_role("link", name="Administração", exact=True).click()
    page.get_by_role("link", name="Laudos", exact=True).click()
    expect(page.get_by_role("heading", name="Pendências")).to_be_visible()
    page.get_by_label("Referência interna (evite o nome completo)").fill("Caso fictício")
    page.get_by_role("button", name="Criar rascunho").click()
    expect(page.get_by_role("heading", name="Editor do laudo")).to_be_visible()
    page.get_by_label("Local de emissão").fill("Cidade fictícia")
    for field in ("Identificação","Descrição da demanda","Procedimento","Análise","Conclusão","Referências"):
        page.get_by_label(field,exact=True).fill(field+" de demonstração")
    expect(page.get_by_label("Prévia do laudo").get_by_text("Análise de demonstração")).to_be_visible()
    page.get_by_role("button", name="Salvar rascunho").click()
    page.get_by_role("button", name="Finalizar PDF").click()
    expect(page.get_by_role("heading", name="Importar laudo assinado")).to_be_visible()
    with page.expect_download() as info: page.get_by_role("button", name="Baixar PDF original").click()
    assert info.value.suggested_filename == "laudo-v1-original.pdf"
    for button, expected in [("Guardar PDF assinado","Registrar comprovante de entrega"),("Registrar entrega","Entregue · v1")]:
        page.get_by_label("Arquivo PDF", exact=False).set_input_files({"name":"ficticio.pdf","mimeType":"application/pdf","buffer":b"%PDF-1.4 ficticio %%EOF"})
        page.get_by_role("checkbox").check()
        page.get_by_role("button", name=button).click()
        expect(page.get_by_text(expected,exact=True)).to_be_visible()
    page.get_by_role("button", name="Voltar aos casos").click()
    expect(page.get_by_text("Nenhum laudo pendente.")).to_be_visible()
    page.get_by_role("button", name="Todos os casos").click()
    expect(page.get_by_role("button", name="Caso fictício",exact=False)).to_be_visible()
    page.goto(base+"/admin?tab=integrations")
    expect(page.get_by_role("button",name="Configurações")).to_be_visible()
    expect(page.get_by_role("heading",name="Integrações")).to_be_visible()
    assert not uncaught, uncaught
    for width, path in [(320,"/"),(1440,"/profissional/laudos")]:
        page.set_viewport_size({"width":width,"height":900}); page.goto(base+path)
        assert page.locator("body").evaluate("e => e.scrollWidth") <= width
    page.get_by_role("button",name="Sair").click()
    expect(page).to_have_url(base+"/admin/login")
    page.goto(base+"/para-psicologos")
    expect(page).to_have_url(base+"/admin/login")
    print("Chromium: agendamento com 409, área profissional, laudo/PDF, anexos, histórico, configurações e responsividade.")
    browser.close()
