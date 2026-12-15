import { Loading } from "./ui/DesignSystem";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useAuth } from "./context/AuthContext";
import { AdminDashboardPage } from "./pages/AdminDashboardPage";
import { AdminLoginPage } from "./pages/AdminLoginPage";
import { HomePage } from "./pages/HomePage";

import { ProfessionalPage } from "./features/clinical-documents/ProfessionalPage";
import { ClinicalCasesPage } from "./features/clinical-documents/ClinicalCasesPage";

import { lazy, Suspense } from "react";

const DesignGuide = import.meta.env.DEV ? lazy(() => import("./ui/DesignGuide")) : null;

function ProtectedRoute({ children }) {
  const location = useLocation();
  const { isAuthenticated, loading } = useAuth();
  if (loading) {
    return (
      <div className="page-loader">
        <Loading />
      </div>
    );
  }
  if (!isAuthenticated) {
    return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />;
  }
  return children;
}

export default function App() {
  return (
    <Routes>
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
      <Route
        path="/para-psicologos"
        element={
          <ProtectedRoute>
            <ProfessionalPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/profissional"
        element={
          <ProtectedRoute>
            <ClinicalCasesPage />
          </ProtectedRoute>
        }
      />
      <Route path="/admin/login" element={<AdminLoginPage />} />
      <Route
        path="/admin"
        element={
          <ProtectedRoute>
            <AdminDashboardPage />
          </ProtectedRoute>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
