import { useAuth } from "../context/AuthContext";
export function Footer() {
  const { features } = useAuth();
  return (
    <footer id="contato" className="site-footer">
      <div className="container footer-grid">
        <div>
          <p className="brand-main">Thais Coletto</p>
          <p>Psicóloga · CRP 07/34396</p>
        </div>
        <div>
          <h2>Contato</h2>
          <p>
            <a href="mailto:contato@thaiscoletto.com.br">contato@thaiscoletto.com.br</a>
          </p>
          <p>Para consultas, veja os horários de atendimento na agenda.</p>
        </div>
        <div>
          {features.portal && (
            <p>
              <a href="/paciente/login">Área do paciente</a>
            </p>
          )}
          <a className="footer-admin" href="/admin/login">
            Área administrativa
          </a>
        </div>
      </div>
      <div className="container footer-bottom">
        <small>© {new Date().getFullYear()} Thais Coletto</small>
      </div>
    </footer>
  );
}
