import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export function AdminLoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const from = useLocation().state?.from;
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      await login(form.email, form.password);
      navigate(from === "/profissional" ? from : "/admin", { replace: true });
    } catch (loginError) {
      setError(loginError.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="admin-login-page">
      <form className="panel admin-login-form" onSubmit={handleSubmit}>
        <p className="overline">Area administrativa</p>
        <h1>Entrar</h1>
        <input
          type="email"
          aria-label="E-mail"
          autoComplete="username"
          placeholder="E-mail"
          value={form.email}
          onChange={(event) => setForm((prev) => ({ ...prev, email: event.target.value }))}
          required
        />
        <input
          type="password"
          aria-label="Senha"
          autoComplete="current-password"
          placeholder="Senha"
          value={form.password}
          onChange={(event) => setForm((prev) => ({ ...prev, password: event.target.value }))}
          required
        />
        <button className="btn btn-primary" type="submit" disabled={loading}>
          {loading ? "Entrando..." : "Entrar"}
        </button>
        {error ? <p className="status-msg error">{error}</p> : null}
        <Link to="/" className="btn btn-ghost">
          Voltar para o site
        </Link>
      </form>
    </main>
  );
}
