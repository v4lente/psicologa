import { ArrowUpRight, BookOpen, LayoutDashboard, LogOut } from "lucide-react";
import { Link, NavLink } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { Brand } from "../../ui/DesignSystem";
import { canOpenWorkspace, evolutionTemplatesPath, reportEditorPath, workspacePath } from "./navigation";

export function WorkspaceHeader({ clinical = false }) {
  const { logout, user, features } = useAuth();
  const has = (role) => user?.roles?.includes(role);
  const showWorkspace = canOpenWorkspace(user, features);
  const links = has("patient")
    ? [
        ["/paciente", "Início"],
        ["/paciente/consultas", "Consultas"],
        ["/paciente/laudos", "Laudos"],
        ["/paciente/perfil", "Perfil"]
      ]
    : [
        ["/admin", has("professional") ? "Agenda" : "Painel"],
        ...(has("professional")
          ? [
              ...(showWorkspace ? [[workspacePath, "Meu dia"], [evolutionTemplatesPath, "Modelos de evolução"]] : []),
              ["/profissional/pacientes", "Pacientes"],
              ...(features.clinical ? [[reportEditorPath, "Laudos"]] : []),
              ...(features.templates ? [["/profissional/modelos", "Meus modelos"]] : [])
            ]
          : []),
        ...(has("admin")
          ? [
              ["/admin/equipe", "Equipe"],
              ...(features.templates ? [["/admin/modelos", "Modelos globais"]] : [])
            ]
          : []),
        ["/conta", "Conta"]
      ];
  return (
    <>
      <header className="site-header">
        <a className="skip-link" href="#workspace">
          Pular para o conteúdo
        </a>
        <div className="container header-inner">
          <Brand />
          <nav className="account-actions" aria-label="Conta">
            {features.platform ? null : clinical ? (
              <Link className="btn btn-ghost" to="/admin">
                <LayoutDashboard /> Administração
              </Link>
            ) : features.clinical ? (
              <Link className="btn btn-ghost" to={reportEditorPath}>
                <BookOpen /> Laudos <ArrowUpRight />
              </Link>
            ) : null}
            <button type="button" className="btn btn-text" onClick={logout}>
              <LogOut /> Sair
            </button>
          </nav>
        </div>
      </header>
      {features.platform && (
        <nav className="container platform-links" aria-label="Áreas">
          <div>
            {links.map(([to, label]) => (
              <NavLink end={!to.endsWith("/pacientes")} key={to} to={to}>
                {label}
              </NavLink>
            ))}
          </div>
        </nav>
      )}
    </>
  );
}

