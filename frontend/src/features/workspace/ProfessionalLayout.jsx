import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  CalendarDays, ClipboardList, FileText, LayoutDashboard, LogOut,
  NotebookTabs, Settings, UserRound, Users
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { WorkspaceHeader } from "../../ui/DesignSystem";
import { canOpenWorkspace, evolutionTemplatesPath, reportEditorPath, workspacePath } from "./navigation";
import "./workspace.css";

export const workspaceLinks = [
  ["", "Meu dia", LayoutDashboard],
  ["/agenda", "Agenda", CalendarDays],
  ["/pacientes", "Pacientes", Users],
  ["/prontuarios", "Prontuários", ClipboardList],
  ["/laudos", "Laudos", FileText],
  ["/modelos", "Modelos", NotebookTabs],
  ["/configuracoes", "Configurações", Settings]
];

export function ProfessionalLayout({ children, clinical }) {
  const { user, features, logout } = useAuth();
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [pathname]);
  if (!canOpenWorkspace(user, features)) {
    return <><WorkspaceHeader clinical={clinical} />{children}</>;
  }
  const section =
    pathname === reportEditorPath ? "/laudos"
    : ["/profissional/modelos", "/admin/modelos"].includes(pathname) ? "/modelos"
    : pathname.startsWith("/profissional/pacientes") ? "/pacientes"
    : pathname.startsWith(workspacePath + "/atendimento/") ? "/agenda"
    : pathname.startsWith(workspacePath + "/pacientes/") && pathname.endsWith("/prontuario") ? "/prontuarios"
    : pathname.startsWith("/admin") || pathname === "/conta" ? "/configuracoes"
    : pathname.slice(workspacePath.length).match(/^\/[^/]+/)?.[0] || "";
  return (
    <div className="v4">
      <header className="v4-header">
        <a className="skip-link" href="#workspace">Pular para o conteúdo</a>
        <Link to={workspacePath} className="v4-brand" aria-label="Thais Coletto, Meu dia">
          <img src="/brand/logo-mark.svg" alt="" width="44" height="44" />
          <span>Thais Coletto<small>Área profissional</small></span>
        </Link>
        <div className="v4-account">
          <Link to="/conta" className="btn btn-text"><UserRound aria-hidden="true" />Minha conta</Link>
          <button type="button" className="btn btn-text" onClick={logout}><LogOut aria-hidden="true" />Sair</button>
        </div>
      </header>
      <div className="v4-layout">
        <aside className="v4-sidebar">
          <nav aria-label="Área profissional">
            {workspaceLinks.filter(([slug]) => slug !== "/laudos" || features.clinical).map(([slug, title, Icon]) => (
              <Link key={slug} to={slug === "/modelos" ? evolutionTemplatesPath : workspacePath + slug}
                aria-current={section === slug ? "page" : undefined}>
                <Icon aria-hidden="true" />{title}
              </Link>
            ))}
          </nav>
          {user.roles.includes("admin") && (
            <Link className="v4-admin-link" to="/admin?tab=content"><Settings aria-hidden="true" />Administração</Link>
          )}
        </aside>
        <div className="professional-content">{children}</div>
      </div>
    </div>
  );
}
