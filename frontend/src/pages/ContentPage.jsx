import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { publicApi } from "../api/publicApi";
import { Footer } from "../components/Footer";
import { Loading, Notice } from "../ui/DesignSystem";
import { NotFoundPage } from "./NotFoundPage";

export function ContentPage() {
  const { slug } = useParams();
  const [result, setResult] = useState(null);
  const [retry, setRetry] = useState(0);
  const current = result?.slug === slug ? result : null;

  useEffect(() => {
    let active = true;
    publicApi.getContent(slug).then(
      (article) => { if (active) setResult({ slug, article }); },
      (error) => { if (active) setResult({ slug, error }); }
    );
    return () => { active = false; };
  }, [slug, retry]);

  useEffect(() => {
    if (current?.article) document.title = current.article.title + " | Thais Coletto";
    if (current?.error?.status === 404) document.title = "Página não encontrada | Thais Coletto";
  }, [current]);

  if (current?.error?.status === 404) return <NotFoundPage back="/#conteudos" label="Voltar aos conteúdos" />;
  return <div className="public-site">
    <main id="conteudo-principal" className="container section stack" tabIndex={-1}>
      <div><Link className="btn btn-ghost" to="/#conteudos">Voltar aos conteúdos</Link></div>
      {!current && <Loading />}
      {current?.error && <>
        <Notice>Não foi possível carregar o conteúdo.</Notice>
        <div><button type="button" className="btn btn-ghost" onClick={() => { setResult(null); setRetry((value) => value + 1); }}>Tentar novamente</button></div>
      </>}
      {current?.article && <article className="panel stack content-article">
        <h1>{current.article.title}</h1>
        <p className="muted">Thais Coletto · <time dateTime={current.article.publishedAt}>
          {new Intl.DateTimeFormat("pt-BR", { dateStyle: "long", timeZone: "America/Sao_Paulo" }).format(new Date(current.article.publishedAt))}
        </time></p>
        <p className="content-body">{current.article.body}</p>
        <div><Link className="btn btn-primary" to="/#agendamento">Ver agenda de atendimento</Link></div>
      </article>}
    </main>
    <Footer />
  </div>;
}
