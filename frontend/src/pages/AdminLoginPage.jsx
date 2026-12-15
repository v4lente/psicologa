import { ArrowLeft, ArrowRight } from "lucide-react";
import { Brand, Notice } from "../ui/DesignSystem";
import { Botanical } from "../ui/Botanical";
import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export function AdminLoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const from = useLocation().state?.from;
  const professional = from === "/profissional" || from === "/para-psicologos";
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    document.title = "Entrar | Thais Coletto";
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      await login(form.email, form.password);
      navigate(professional ? from : "/admin", { replace: true });
    } catch (loginError) {
      setError(loginError.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="admin-login-page">
      <div className="panel login-card">
        <div className="login-brand">
          <Brand />
          <Botanical />
        </div>
        <form className="stack admin-login-form" onSubmit={handleSubmit}>
          <p className="overline">{professional ? "Área profissional" : "Área administrativa"}</p>
          <h1>Entrar</h1>
          <label>
            E-mail
            <input
              type="email"
              aria-label="E-mail"
              autoComplete="username"
              value={form.email}
              onChange={(event) => setForm((prev) => ({ ...prev, email: event.target.value }))}
              required
            />
          </label>
          <label>
            Senha
            <input
              type="password"
              aria-label="Senha"
              autoComplete="current-password"
              value={form.password}
              onChange={(event) => setForm((prev) => ({ ...prev, password: event.target.value }))}
              required
            />
          </label>
          <button className="btn btn-primary" type="submit" disabled={loading}>
            {loading ? "Entrando…" : "Entrar"} <ArrowRight />
          </button>
          <Notice>{error}</Notice>
          <Link to="/" className="btn btn-text">
            <ArrowLeft />
            Voltar para o site
          </Link>
        </form>
      </div>
    </main>
  );
}
