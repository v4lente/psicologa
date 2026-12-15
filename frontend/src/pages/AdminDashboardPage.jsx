import { useEffect } from "react";
import { CalendarDays, Clock3, FileText, NotebookPen, Settings2 } from "lucide-react";
import { WorkspaceHeader } from "../ui/DesignSystem";
import { Botanical } from "../ui/Botanical";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AdminAppointmentsTable } from "../components/AdminAppointmentsTable";
import { AdminAvailabilityManager } from "../components/AdminAvailabilityManager";
import { AdminContentManager } from "../components/AdminContentManager";
import { AdminIntegrationsPanel } from "../components/AdminIntegrationsPanel";
import { useAuth } from "../context/AuthContext";

const tabs = [
  { id: "appointments", label: "Agendamentos", icon: CalendarDays },
  { id: "availability", label: "Disponibilidade", icon: Clock3 },
  { id: "content", label: "Conteúdos", icon: NotebookPen },
  { id: "settings", label: "Configurações", icon: Settings2 }
];

export function AdminDashboardPage() {
  const { token, user, features } = useAuth();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const tab = searchParams.get("tab") === "integrations" ? "settings" : searchParams.get("tab");
  const allowed = tabs.filter(
    (t) => !features.platform || user.roles.includes(t.id === "content" ? "admin" : "professional")
  );
  const current = allowed.find((item) => item.id === tab) || allowed[0];
  const activeTab = current.id;

  useEffect(() => {
    document.title = current.label + " | Administração";
  }, [current]);

  function handleTabChange(tabId) {
    const next = new URLSearchParams(searchParams.toString());
    next.set("tab", tabId);
    navigate(`/admin?${next.toString()}`, { replace: true });
  }

  return (
    <>
      <WorkspaceHeader />
      <main id="workspace" tabIndex={-1}>
        <header className="welcome">
          <div className="container">
            <Botanical />
            <div className="welcome-copy">
              <p className="overline">Painel administrativo</p>
              <h1>
                Olá, <em>{user?.name || "Admin"}</em>
              </h1>
              <p className="today">
                <CalendarDays />
                {new Date().toLocaleDateString("pt-BR", { dateStyle: "full" })}
              </p>
            </div>
          </div>
        </header>
        <nav className="tabs" aria-label="Painel administrativo">
          <div className="container">
            {allowed.map((tab) => (
              <button
                key={tab.id}
                type="button"
                aria-current={activeTab === tab.id ? "page" : undefined}
                onClick={() => handleTabChange(tab.id)}
              >
                <tab.icon /> {tab.label}
              </button>
            ))}
            <Link className="btn btn-text" to="/para-psicologos">
              <FileText /> Para psicólogos
            </Link>
          </div>
        </nav>
        <div className="container workspace-body">
          {activeTab === "appointments" ? (
            <AdminAppointmentsTable token={token} onConfigure={() => handleTabChange("availability")} />
          ) : null}
          {activeTab === "availability" ? <AdminAvailabilityManager token={token} /> : null}
          {activeTab === "content" ? <AdminContentManager token={token} /> : null}
          {activeTab === "settings" ? <AdminIntegrationsPanel token={token} /> : null}
        </div>
      </main>
    </>
  );
}
