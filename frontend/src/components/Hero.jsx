import { ArrowUpRight } from "lucide-react";

export function Hero() {
  const portrait = import.meta.env.VITE_THAIS_PORTRAIT_URL;
  return (
    <section id="inicio" className="hero" aria-labelledby="hero-title">
      <div className="container hero-grid">
        <div className="hero-copy">
          <p className="overline">Psicologia clínica · CRP 07/34396</p>
          <h1 id="hero-title">
            Um espaço para <em>ser escutado.</em>
          </h1>
          <p>
            Psicoterapia e avaliação psicológica com Thais Coletto. Um espaço de escuta para falar sobre o que
            te trouxe até aqui, no teu tempo.
          </p>
          <div className="hero-actions">
            <a href="#agendamento" className="btn btn-primary">
              Agendar atendimento <ArrowUpRight />
            </a>
            <a className="hero-secondary" href="#conteudos">
              Explorar conteúdos
            </a>
          </div>
        </div>
        <div className={`hero-art${portrait ? " hero-portrait" : ""}`}>
          {portrait ? (
            <img src={portrait} alt="Thais Coletto" width="480" height="520" />
          ) : (
            <>
              <img src="/brand/logo-mark.svg" alt="" width="220" height="180" />
              <span>CLÍNICA E ESCUTA</span>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
