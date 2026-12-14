import { Link } from "react-router-dom";

export function Header() {
  return (
    <header className="site-header">
      <a className="skip-link" href="#conteudo-principal">Pular para o conteúdo</a>
      <div className="container header-inner">
        <a className="brand" href="#inicio">
          <img src="/brand/logo-mark.svg" alt="" width="44" height="36" />
          <span>Thais Coletto <small>Psicóloga</small></span>
        </a>
        <nav className="top-nav" aria-label="Navegação principal">
          <a href="#sobre">Sobre</a>
          <a href="#conteudos">Conteúdos</a>
          <Link to="/para-psicologos">Para psicólogos</Link>
          <a href="#agendamento" className="nav-booking">Agendar</a>
        </nav>
      </div>
    </header>
  );
}
