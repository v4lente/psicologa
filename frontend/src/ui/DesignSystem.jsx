import {
  BookOpen,
  CalendarDays,
  CircleAlert,
  CircleCheck,
  LoaderCircle,
  LogOut,
  Pencil,
  Trash2,
  ArrowUpRight,
  LayoutDashboard
} from "lucide-react";
import { Link, NavLink } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import {
  canOpenWorkspace, evolutionTemplatesPath, workspacePath
} from "../features/workspace/navigation";

export function Brand({ home = false }) {
  const mark = (
    <>
      <img src="/brand/logo-mark.svg" alt="" width="60" height="50" />
      <span>
        Thais Coletto<small>Psicóloga</small>
      </span>
    </>
  );
  return home ? (
    <a className="brand" href="#inicio">
      {mark}
    </a>
  ) : (
    <Link className="brand" to="/" aria-label="Thais Coletto, psicóloga — página inicial">
      {mark}
    </Link>
  );
}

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
              [workspacePath, "Meu dia"],
              [evolutionTemplatesPath, "Modelos de evolução"],
              ["/profissional/pacientes", "Pacientes"],
              ...(features.clinical ? [["/profissional", "Laudos"]] : []),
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
            {!features.platform && showWorkspace && (
              <>
                <Link className="btn btn-ghost" to={workspacePath}>
                  <LayoutDashboard aria-hidden="true" /> Área de trabalho V4
                </Link>
                <Link className="btn btn-text" to={evolutionTemplatesPath}>
                  Modelos de evolução
                </Link>
              </>
            )}
            {features.platform ? null : clinical ? (
              <Link className="btn btn-ghost" to="/admin">
                <LayoutDashboard /> Administração
              </Link>
            ) : features.clinical ? (
              <Link className="btn btn-ghost" to="/profissional">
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

export function DateField({ label, value, ...props }) {
  const [date, time] = value.split("T");
  const formatted = date.split("-").reverse().join("/");
  return (
    <label>
      {label}
      <span className="date-field">
        <input type="date" aria-label={label} value={value} {...props} />
        <span aria-hidden="true">
          {date ? [formatted, time].filter(Boolean).join(" · ") : "Selecionar data"}
          <CalendarDays />
        </span>
      </span>
    </label>
  );
}

export function Notice({ children, type = "error" }) {
  const error = type === "error";
  return children ? (
    <div role={error ? "alert" : "status"} className={`status-msg ${type}`}>
      {error ? <CircleAlert /> : <CircleCheck />}
      <div>{children}</div>
    </div>
  ) : null;
}

export function Loading({ children = "Carregando…" }) {
  return (
    <div className="loading" role="status">
      <LoaderCircle /> {children}
    </div>
  );
}

export function EmptyState({ icon: Icon = CalendarDays, title, children }) {
  return (
    <div className="empty-state">
      <span className="empty-art" aria-hidden="true">
        <Icon />
      </span>
      <h3>{title}</h3>
      {children}
    </div>
  );
}

export function DataTable({ columns, label, children, empty, loading }) {
  return (
    <div className="data-table" aria-busy={loading}>
      <table aria-label={label}>
        <thead>
          <tr>
            {columns.map((column) => (
              <th scope="col" key={column}>
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
      {loading ? <Loading /> : empty}
    </div>
  );
}

export function RowActions({ onEdit, onDelete }) {
  return (
    <div className="row-actions">
      <button className="btn btn-text" type="button" onClick={onEdit}>
        <Pencil /> Editar
      </button>
      <button className="btn btn-text danger" type="button" onClick={onDelete}>
        <Trash2 /> Excluir
      </button>
    </div>
  );
}
