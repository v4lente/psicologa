import { useEffect, useState } from "react";
import { publicApi } from "../api/publicApi";
import { BookingCalendar } from "../components/BookingCalendar";
import { FeaturedContent } from "../components/FeaturedContent";
import { Footer } from "../components/Footer";
import { Header } from "../components/Header";
import { Hero } from "../components/Hero";

export function HomePage() {
  const [contents, setContents] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    document.title = "Thais Coletto | Psicóloga";
    let active = true;
    async function load() {
      try {
        const data = await publicApi.getContents();
        if (!active) return;
        setContents(data);
      } catch {
        if (!active) return;
        setError("Não foi possível carregar os textos. Tente novamente mais tarde.");
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="public-site">
      <Header />
      <main id="conteudo-principal" tabIndex={-1}>
        <Hero />
        <section id="sobre" className="section" aria-labelledby="about-title">
          <div className="container section-header">
            <p className="overline">Sobre a profissional</p>
            <h2 id="about-title">Thais Coletto</h2>
            <p>Psicóloga · CRP 07/34396. Atua com psicoterapia e avaliação psicológica.</p>
          </div>
        </section>
        <BookingCalendar />
        <FeaturedContent error={error} contents={contents} />
      </main>
      <Footer />
    </div>
  );
}
