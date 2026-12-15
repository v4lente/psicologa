import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { adminApi } from "../../api/adminApi";
import { useAuth } from "../../context/AuthContext";
import { Loading, Notice, WorkspaceHeader } from "../../ui/DesignSystem";

export function ProfessionalPage() {
  const { token, logout } = useAuth();
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    document.title = "Para psicólogos | Psicóloga Thais";
    let active = true;
    adminApi.getProfessionalPreview(token).then(
      data => {
        if (active) setPreview(data);
      },
      err => {
        if (!active) return;
        if (err.status === 401) logout();
        else setError("Não foi possível carregar a demonstração. Tente novamente mais tarde.");
      }
    );
    return () => { active = false; };
  }, [token, logout]);

  return (
    <div className="public-site">
      <WorkspaceHeader clinical />
      <main className="container" id="workspace" tabIndex={-1}>
        {error ? <Notice>{error}</Notice> : preview ? <Preview content={preview} /> : <Loading />}
      </main>
    </div>
  );
}

function Preview({ content }) {
  const { eyebrow, title, highlight, intro, sample, steps } = content;
  return (
    <>
      <section className="pro-hero" aria-labelledby="pro-title">
        <div>
          <p className="overline">{eyebrow}</p>
          <h1 id="pro-title">{title} <em>{highlight}</em></h1>
          <p>{intro}</p>
          <div className="actions">
            <a href="#demonstracao" className="btn btn-primary">Ver exemplo de laudo</a>
            <Link className="btn btn-ghost" to="/profissional">
              Acessar área profissional <ArrowUpRight />
            </Link>
          </div>
        </div>
        <article className="panel pro-paper" id="demonstracao" aria-label="Exemplo de laudo fictício">
          <p className="overline">{sample.label}</p>
          <h2>{sample.title}</h2>
          <p><span className="badge success">{sample.status}</span> · {sample.version}</p>
          {sample.sections.map(section => (
            <section key={section.title}>
              <h3>{section.title}</h3>
              {section.text && <p>{section.text}</p>}
            </section>
          ))}
        </article>
      </section>
      <section className="pro-flow" aria-label="Fluxo de trabalho">
        {steps.map(step => (
          <article key={step.title}>
            <strong>{step.title}</strong>
            <p>{step.text}</p>
          </article>
        ))}
      </section>
    </>
  );
}
