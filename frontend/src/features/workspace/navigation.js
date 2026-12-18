export const workspacePath = "/profissional/area";
export const evolutionTemplatesPath = workspacePath + "/modelos";
export const reportEditorPath = "/profissional/laudos";
export const patientIdPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
export const patientTabs = [
  ["", "Visão geral"], ["timeline", "Linha do tempo"], ["prontuario", "Prontuário"],
  ["consultas", "Consultas"], ["documentos", "Documentos"], ["plano", "Plano terapêutico"],
  ["cadastro", "Cadastro"], ["portal", "Acesso ao portal"]
];

export const workspacePages = [
  ["", "Meu dia"], ["/agenda", "Agenda"], ["/pacientes", "Pacientes"], ["/prontuarios", "Prontuários"],
  ["/laudos", "Laudos"], ["/modelos", "Modelos"], ["/configuracoes", "Configurações"]
];

export const portalPages = {
  "/paciente": "Área do paciente", "/paciente/consultas": "Minhas consultas",
  "/paciente/laudos": "Meus laudos", "/paciente/perfil": "Meu perfil"
};

export function routeInfo(pathname) {
  const path = pathname.replace(/\/$/, "") || "/";
  const patient = path.match(/^\/profissional\/area\/pacientes\/([^/]+)(?:\/([^/]+))?$/);
  if (patient) {
    const tab = patientIdPattern.test(patient[1]) && patientTabs.find(([slug]) => slug === (patient[2] || ""));
    const section = patient[2] === "prontuario" ? "/prontuarios" : "/pacientes";
    return { title: tab ? (patient[2] ? tab[1] : "Ficha do paciente") : "Página não encontrada", section, back: workspacePath + section };
  }
  if (/^\/profissional\/area\/atendimento\/[1-9]\d*$/.test(path))
    return { title: "Atendimento", section: "/agenda", back: workspacePath + "/agenda" };
  const workspace = workspacePages.find(([slug]) => path === workspacePath + slug);
  if (workspace) return { title: workspace[1], section: workspace[0], back: workspacePath };
  if (portalPages[path]) return { title: portalPages[path], back: "/paciente" };
  const pages = {
    "/admin": ["Painel", "/configuracoes"], "/admin/login": ["Entrar"], "/paciente/login": ["Entrar no portal"],
    "/conta/ativar": ["Ativar conta"], "/paciente/ativar": ["Ativar conta"], "/conta": ["Minha conta", "/configuracoes"],
    "/admin/equipe": ["Equipe clínica", "/configuracoes"], "/admin/modelos": ["Modelos globais", "/modelos"],
    "/profissional/modelos": ["Meus modelos", "/modelos"], [reportEditorPath]: ["Laudos", "/laudos"],
    "/profissional/pacientes": ["Pacientes", "/pacientes"], "/para-psicologos": ["Área profissional"],
    "/profissional": ["Área profissional"], "/design-system": ["Design system"]
  };
  if (pages[path]) return { title: pages[path][0], section: pages[path][1], back: "/admin" };
  if (/^\/profissional\/pacientes\/[a-f\d-]+$/i.test(path)) return { title: "Ficha do paciente", section: "/pacientes", back: "/profissional/pacientes" };
  return { title: "Página não encontrada", back: path.startsWith(workspacePath) ? workspacePath : "/" };
}

export function canOpenWorkspace(user, features) {
  return Boolean(features.platform && features.workspace && user?.roles?.includes("professional"));
}
