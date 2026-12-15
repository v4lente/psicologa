import { QRCodeSVG } from "qrcode.react";
import { apiRequest } from "../api/client";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Brand, Notice } from "../ui/DesignSystem";
import { Botanical } from "../ui/Botanical";
import { useEffect, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { canOpenWorkspace, workspacePath } from "../features/workspace/navigation";

export function AdminLoginPage() {
  const { login, features, loading: initializing } = useAuth();
  const location = useLocation(),
    patient = location.pathname.startsWith("/paciente"),
    activation = location.pathname.endsWith("ativar");
  const [token] = useState(() => window.location.hash.slice(1));
  const [challenge, setChallenge] = useState(null),
    [code, setCode] = useState(""),
    [message, setMessage] = useState("");
  useEffect(() => {
    if (!activation) return;
    window.history.replaceState(window.history.state, "", location.pathname);
    apiRequest("/auth/activation", { method: "POST", body: { token } }).then(setChallenge, (e) =>
      setError(e.message)
    );
  }, [activation, token]);
  const navigate = useNavigate();
  const from = useLocation().state?.from;
  const professional = from?.startsWith("/profissional") || from === "/para-psicologos";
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
      if (activation) {
        await apiRequest("/auth/activate", {
          method: "POST",
          body: { token, password: form.password, code }
        });
        window.location.replace(patient ? "/paciente/login?ativado=1" : "/admin/login?ativado=1");
        return;
      }
      const result = await login(form.email, form.password, code || undefined);
      if (result.challenge) {
        setChallenge(result);
        return;
      }
      const roles = result.user.roles || [];
      const home = roles.includes("patient")
        ? "/paciente"
        : canOpenWorkspace(result.user, result.user.features || features)
          ? workspacePath
          : "/admin";
      navigate(from?.startsWith("/") && !from.startsWith("//") && !roles.includes("patient") ? from : home, { replace: true });
    } catch (loginError) {
      setError(loginError.message);
    } finally {
      setLoading(false);
    }
  }

  if (!initializing && ((patient && !features.portal) || (activation && !features.platform))) {
    return <Navigate to="/" replace />;
  }
  return (
    <main className="admin-login-page">
      <div className="panel login-card">
        <div className="login-brand">
          <Brand />
          <Botanical />
        </div>
        <form className="stack admin-login-form" onSubmit={handleSubmit}>
          <p className="overline">
            {patient ? "Área do paciente" : professional ? "Área profissional" : "Área administrativa"}
          </p>
          <h1>{activation ? "Definir senha" : "Entrar"}</h1>
          {location.search.includes("ativado=1") && (
            <p>Senha definida. Aguarde o próximo código para entrar.</p>
          )}
          {!activation && (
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
          )}
          <label>
            {activation ? "Nova senha (12 a 72 caracteres)" : "Senha"}
            <input
              type="password"
              aria-label="Senha"
              minLength={activation ? 12 : undefined}
              maxLength={activation ? 72 : undefined}
              autoComplete={activation ? "new-password" : "current-password"}
              value={form.password}
              onChange={(event) => setForm((prev) => ({ ...prev, password: event.target.value }))}
              required
            />
          </label>
          {challenge && (
            <>
              {challenge.uri && (
                <>
                  <p>Cadastre a conta no aplicativo autenticador pelo QR Code ou use a chave abaixo.</p>
                  <QRCodeSVG value={challenge.uri} size={165} marginSize={4} />
                  <code style={{ overflowWrap: "anywhere" }}>{challenge.key}</code>
                </>
              )}
              <label>
                Código do autenticador
                <input
                  required
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                />
              </label>
            </>
          )}
          <button
            className="btn btn-primary"
            type="submit"
            disabled={loading || initializing || (activation && !challenge)}
          >
            {loading ? "Aguarde…" : activation ? "Salvar senha" : "Entrar"} <ArrowRight />
          </button>
          <Notice>{error}</Notice>
          <Notice type="success">{message}</Notice>
          {features.platform && !activation && (
            <button
              type="button"
              className="btn btn-text"
              onClick={async () => {
                try {
                  await apiRequest("/auth/recover", { method: "POST", body: { email: form.email } });
                  setMessage("Se houver uma conta ativa, enviaremos instruções ao e-mail informado.");
                  setError("");
                } catch {
                  setError("Confira o e-mail e tente novamente.");
                }
              }}
            >
              Esqueci minha senha
            </button>
          )}
          <Link to="/" className="btn btn-text">
            <ArrowLeft />
            Voltar para o site
          </Link>
        </form>
      </div>
    </main>
  );
}
