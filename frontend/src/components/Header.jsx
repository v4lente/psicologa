import { Brand } from "../ui/DesignSystem";

export function Header() {
  return (
    <header className="site-header">
      <a className="skip-link" href="#conteudo-principal">
        Pular para o conteúdo
      </a>
      <div className="container header-inner">
        <Brand home />
        <nav className="top-nav" aria-label="Navegação principal">
          <a href="#sobre">Sobre</a>
          <a href="#conteudos">Conteúdos</a>
          <a href="#agendamento" className="btn btn-ghost">
            Agendar
          </a>
        </nav>
      </div>
    </header>
  );
}
