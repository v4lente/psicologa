import { apiRequest } from "../api/client";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { adminApi } from "../api/adminApi";

const AuthContext = createContext(null);
const TOKEN_KEY = "thais_admin_token";

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY));
  const [features, setFeatures] = useState({});
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const session = await apiRequest("/auth/session");
        if (!active) return;
        setFeatures(session.features || {});
        if (session.features?.platform) {
          localStorage.removeItem(TOKEN_KEY);
          setUser(session.user);
          setToken(session.user ? "cookie" : null);
          return;
        }
        if (!token) return;
        const data = await adminApi.me(token);
        if (!active) return;
        setUser(data.user);
      } catch {
        localStorage.removeItem(TOKEN_KEY);
        if (!active) return;
        setToken(null);
        setUser(null);
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }
    load();
    const clear = () => {
      setUser(null);
      setToken(null);
    };
    window.addEventListener("session-expired", clear);
    return () => {
      active = false;
      window.removeEventListener("session-expired", clear);
    };
  }, []);

  async function login(email, password, code) {
    const data = await adminApi.login({ email, password, code });
    if (data.challenge) return data;
    if (data.token) localStorage.setItem(TOKEN_KEY, data.token);
    setToken(data.token || "cookie");
    if (data.user.features) setFeatures(data.user.features);
    setUser(data.user);
    return data;
  }

  async function logout() {
    if (token === "cookie") {
      try {
        await apiRequest("/auth/logout", { method: "POST" });
      } catch {
        window.alert("Falha ao encerrar a sessão. Tente novamente.");
        return;
      }
    }
    localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setUser(null);
  }

  const value = useMemo(
    () => ({
      features,
      token,
      user,
      loading,
      isAuthenticated: Boolean(token),
      login,
      logout
    }),
    [features, token, user, loading]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth deve ser usado dentro de AuthProvider");
  }
  return context;
}
