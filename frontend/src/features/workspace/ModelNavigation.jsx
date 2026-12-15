import { NavLink } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { canOpenWorkspace, evolutionTemplatesPath } from "./navigation";

export function ModelNavigation() {
  const { user, features } = useAuth();
  if (!canOpenWorkspace(user, features) || !features.templates) return null;
  return (
    <nav className="v4-profile-tabs" aria-label="Tipos de modelo">
      <NavLink to={evolutionTemplatesPath} end>Evolução</NavLink>
      <NavLink to="/profissional/modelos" end>Laudos pessoais</NavLink>
      {user.roles.includes("admin") && <NavLink to="/admin/modelos" end>Laudos globais</NavLink>}
    </nav>
  );
}
