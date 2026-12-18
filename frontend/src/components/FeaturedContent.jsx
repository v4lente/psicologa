import { BookOpen } from "lucide-react";
import { Link } from "react-router-dom";
import { EmptyState, Loading, Notice } from "../ui/DesignSystem";

export function FeaturedContent({ contents, error }) {
  return (
    <section id="conteudos" className="section">
      <div className="container">
        <div className="section-header">
          <p className="overline">Conteúdos</p>
          <h2>Leituras e reflexões</h2>
        </div>
        <Notice>{error}</Notice>
        {!contents && !error && <Loading />}
        {contents?.length === 0 && (
          <EmptyState icon={BookOpen} title="Ainda não há conteúdos publicados">
            <p>Volte em outro momento para acompanhar novos textos.</p>
          </EmptyState>
        )}
        <div className="cards-grid">
          {contents?.map((content) => (
            <article className="panel card" key={content.id}>
              {content.isFeatured ? <span className="badge success">Destaque</span> : null}
              <h3><Link to={"/conteudos/" + encodeURIComponent(content.slug)}>{content.title}</Link></h3>
              <p>{content.excerpt}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
