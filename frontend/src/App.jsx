import { Loading } from "./ui/DesignSystem";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useAuth } from "./context/AuthContext";
import { HomePage } from "./pages/HomePage";
import { ContentPage } from "./pages/ContentPage";
import { NotFoundPage } from "./pages/NotFoundPage";

import { canOpenWorkspace, reportEditorPath, routeInfo, workspacePath } from "./features/workspace/navigation";

import { lazy, Suspense, useEffect } from "react";

const Platform = lazy(() => import("./features/platform/Platform"));
const ClinicalWorkspace = lazy(() => import("./features/workspace/ClinicalWorkspace"));
const AdminDashboardPage = lazy(() => import("./pages/AdminDashboardPage").then((module) => ({ default: module.AdminDashboardPage })));
const AdminLoginPage = lazy(() => import("./pages/AdminLoginPage").then((module) => ({ default: module.AdminLoginPage })));
const ClinicalCasesPage = lazy(() => import("./features/clinical-documents/ClinicalCasesPage").then((module) => ({ default: module.ClinicalCasesPage })));
const DesignGuide = import.meta.env.DEV ? lazy(() => import("./ui/DesignGuide")) : null;

function ProtectedRoute({ children }) {
  const location = useLocation();
  const { isAuthenticated, loading, user, features } = useAuth();
  if (loading) {
    return (
      <div className="page-loader">
        <Loading />
      </div>
    );
  }
  if (location.pathname.startsWith("/paciente") && !features.portal) return <Navigate to="/" replace />;
  if (!isAuthenticated) {
    return (
      <Navigate
        to={location.pathname.startsWith("/paciente") ? "/paciente/login" : "/admin/login"}
        replace
        state={{ from: location.pathname + location.search }}
      />
    );
  }
  if (features.platform) {
    const path = location.pathname,
      roles = user.roles;
    if (path.startsWith("/paciente") && !roles.includes("patient")) return <Navigate replace to="/admin" />;
    if (roles.includes("patient") && !path.startsWith("/paciente"))
      return <Navigate replace to="/paciente" />;
    if (
      (path.startsWith("/profissional") && !roles.includes("professional")) ||
      (path.startsWith("/admin/") && !roles.includes("admin"))
    )
      return <Navigate replace to="/admin" />;
  }
  return children;
}

function ProfessionalEntry() {
  const { user, features } = useAuth();
  const { search } = useLocation();
  const destination = features.clinical && new URLSearchParams(search).has("case")
    ? reportEditorPath + search
    : canOpenWorkspace(user, features) ? workspacePath
      : features.clinical ? reportEditorPath : "/admin";
  return <Navigate replace to={destination} />;
}

function LegacyWorkspaceAddress() {
  const { pathname, search, hash } = useLocation();
  return <Navigate replace to={pathname.replace(/^\/profissional\/v4(?=\/|$)/, workspacePath) + search + hash} />;
}

function ProfessionalReports() {
  const { user, features } = useAuth();
  const { search } = useLocation();
  if (!features.clinical) return <Navigate replace to={canOpenWorkspace(user, features) ? workspacePath : "/admin"} />;
  if (canOpenWorkspace(user, features) && !new URLSearchParams(search).has("case")) {
    return <Navigate replace to={workspacePath + "/laudos"} />;
  }
  return <ClinicalCasesPage />;
}

export default function App() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    const title = pathname === "/" ? "Psicóloga" : routeInfo(pathname).title;
    if (!pathname.startsWith("/conteudos/")) document.title = pathname === "/" ? `Thais Coletto | ${title}` : `${title} | Thais Coletto`;
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
    else window.scrollTo({ top: 0, behavior: "instant" });
  }, [pathname, hash]);
  return (
    <Suspense fallback={<Loading />}><Routes>
      {DesignGuide && (
        <Route
          path="/design-system"
          element={
            <Suspense fallback={<Loading />}>
              <DesignGuide />
            </Suspense>
          }
        />
      )}
      <Route path="/" element={<HomePage />} />
      <Route path="/conteudos/:slug" element={<ContentPage />} />
      <Route
        path={workspacePath + "/*"}
        element={
          <ProtectedRoute>
            <Suspense fallback={<Loading />}>
              <ClinicalWorkspace />
            </Suspense>
          </ProtectedRoute>
        }
      />
      <Route path="/profissional/v4/*" element={<LegacyWorkspaceAddress />} />
      {["/para-psicologos", "/profissional"].map((path) => (
        <Route key={path} path={path} element={<ProtectedRoute><ProfessionalEntry /></ProtectedRoute>} />
      ))}
      <Route
        path={reportEditorPath}
        element={
          <ProtectedRoute>
            <ProfessionalReports />
          </ProtectedRoute>
        }
      />
      {["/paciente/login", "/paciente/ativar", "/conta/ativar"].map((path) => (
        <Route key={path} path={path} element={<AdminLoginPage />} />
      ))}
      {[
        "/paciente",
        "/paciente/consultas",
        "/paciente/laudos",
        "/paciente/perfil",
        "/admin/equipe",
        "/admin/modelos",
        "/profissional/pacientes",
        "/profissional/pacientes/:patientId",
        "/profissional/modelos",
        "/conta"
      ].map((path) => (
        <Route
          key={path}
          path={path}
          element={
            <ProtectedRoute>
              <Suspense fallback={<Loading />}>
                <Platform />
              </Suspense>
            </ProtectedRoute>
          }
        />
      ))}
      <Route path="/admin/login" element={<AdminLoginPage />} />
      <Route
        path="/admin"
        element={
          <ProtectedRoute>
            <AdminDashboardPage />
          </ProtectedRoute>
        }
      />
      <Route path="/paciente/*" element={<NotFoundPage back="/paciente" label="Voltar ao portal" />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes></Suspense>
  );
}
