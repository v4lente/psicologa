import { useEffect } from "react";
import { Link } from "react-router-dom";
import "./professional.css";

export function ProfessionalPage() {
  useEffect(() => { document.title = "Para psicólogos | Psicóloga Thais"; }, []);
  return (
    <main className="professional public-site">
      <div className="pro-wrap">
        <nav className="pro-top" aria-label="Navegação profissional">
          <Link to="/">← Site da Thais</Link>
          <Link to="/profissional">Acessar área profissional</Link>
        </nav>
        <section className="pro-hero" aria-labelledby="pro-title">
          <div>
            <p className="pro-eyebrow">Área para psicólogas e psicólogos</p>
            <h1 id="pro-title">Do rascunho ao laudo assinado.</h1>
            <p>Organize seus laudos por caso, revise a versão final e acompanhe assinatura e entrega no mesmo lugar.</p>
            <a href="#demonstracao" className="btn btn-primary">Ver exemplo de laudo</a>
          </div>
          <article className="pro-paper" id="demonstracao" aria-label="Exemplo de laudo fictício">
            <p className="pro-eyebrow">Amostra fictícia · sem dados clínicos</p>
            <h2>Laudo Psicológico</h2>
            <p><span className="pro-badge">Pronto para assinatura</span> · Versão 02</p>
            <h3>01 Identificação</h3><p>Informações da pessoa avaliada, finalidade e autoria.</p>
            <h3>02 Descrição da demanda</h3><p>Motivo da avaliação e contexto do documento.</p>
            <h3>03 Procedimento</h3><p>Fontes e procedimentos registrados pela profissional.</p>
            <h3>04 Análise · 05 Conclusão · 06 Referências</h3>
          </article>
        </section>
        <section className="pro-flow" aria-label="Fluxo de trabalho">
          <article><strong>01 · Escrever e revisar</strong><p>Veja o conteúdo e a prévia lado a lado.</p></article>
          <article><strong>02 · Exportar e assinar</strong><p>Gere um PDF e importe a cópia assinada externamente.</p></article>
          <article><strong>03 · Registrar a entrega</strong><p>Guarde o comprovante separado do documento.</p></article>
        </section>
      </div>
    </main>
  );
}
