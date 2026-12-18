import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  CalendarDays, ClipboardList, Ellipsis, FileText, LayoutDashboard, LogOut,
  NotebookTabs, Play, Settings, UserRound, Users
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { WorkspaceHeader } from "./WorkspaceHeader";
import { useRequest } from "../platform/shared";
import { preloadRichEditor } from "../platform/RichEditor";
import { workspaceApi } from "./remote";
import { useDraftNavigation } from "./draftNavigation";
import { canOpenWorkspace, evolutionTemplatesPath, routeInfo, workspacePages, workspacePath } from "./navigation";
import "../platform/platform.css";
import "./clinical-workspace.css";

const icons = { "": LayoutDashboard, "/agenda": CalendarDays, "/pacientes": Users, "/prontuarios": ClipboardList,
  "/laudos": FileText, "/modelos": NotebookTabs, "/configuracoes": Settings };

export function ProfessionalLayout({ children, clinical, activeAppointment, mutation }) {
  const { user, features, logout } = useAuth();
  const draftNavigation = useDraftNavigation();
  const { pathname } = useLocation();
  const [more, setMore] = useState(false);
  const hasWorkspace = canOpenWorkspace(user, features);
  const active = useRequest(hasWorkspace && activeAppointment === undefined ? workspaceApi + "/active" : null, mutation);
  useEffect(() => {
    setMore(false);
    document.getElementById("workspace")?.focus({ preventScroll: true });
  }, [pathname]);
  if (!hasWorkspace) {
    return <><WorkspaceHeader clinical={clinical} />{children}</>;
  }
  const { section } = routeInfo(pathname);
  const pages = workspacePages.filter(([slug]) => slug !== "/laudos" || features.clinical);
  function menuLink([slug, title]) {
    const Icon = icons[slug];
    return <Link key={slug} to={slug === "/modelos" ? evolutionTemplatesPath : workspacePath + slug}
      aria-current={section === slug ? "page" : undefined}><Icon aria-hidden="true" />{title}</Link>;
  }
  const administration = user.roles.includes("admin") &&
    <Link className="v4-admin-link" to="/admin?tab=content"><Settings aria-hidden="true" />Administração</Link>;
  const activeId = activeAppointment === undefined ? active.data?.id : activeAppointment;
  const activePath = activeId && workspacePath + "/atendimento/" + activeId;
  return (
    <div className="v4">
      <header className="v4-header">
        <a className="skip-link" href="#workspace">Pular para o conteúdo</a>
        <Link to={workspacePath} className="v4-brand">
          <img src="/brand/logo-mark.svg" alt="" width="44" height="44" />
          <span>Thais Coletto <small>Área profissional</small></span>
        </Link>
        <div className="v4-account">
          <Link to="/conta" className="btn btn-text"><UserRound aria-hidden="true" />Minha conta</Link>
          <button type="button" className="btn btn-text" onClick={() => draftNavigation ? draftNavigation.leave(logout) : logout()}><LogOut aria-hidden="true" />Sair</button>
        </div>
      </header>
      <div className="v4-layout">
        <aside className="v4-sidebar">
          <nav className="v4-desktop-nav" aria-label="Área profissional">
            {pages.map(menuLink)}
            {administration}
          </nav>
          <nav className="v4-mobile-nav" aria-label="Área profissional">
            {pages.slice(0, 3).map(menuLink)}
            <details open={more} onToggle={(event) => setMore(event.currentTarget.open)}>
              <summary data-active={pages.slice(3).some(([slug]) => slug === section)}><Ellipsis aria-hidden="true" />Mais</summary>
              <div className="v4-more-links">{pages.slice(3).map(menuLink)}{administration}</div>
            </details>
            {activePath && pathname !== activePath && <Link className="v4-resume" to={activePath} onClick={preloadRichEditor}><Play aria-hidden="true" />Retomar atendimento</Link>}
          </nav>
        </aside>
        <div className="professional-content">{children}</div>
      </div>
    </div>
  );
}
