import { Link } from "react-router-dom";

export function NotFoundPage({ back = "/", label = "Voltar ao início" }) {
  return <main id="conteudo-principal" className="container section stack" tabIndex={-1}>
    <h1>Página não encontrada</h1>
    <p>Confira o endereço ou use o link para continuar.</p>
    <div><Link className="btn btn-primary" to={back}>{label}</Link></div>
  </main>;
}
