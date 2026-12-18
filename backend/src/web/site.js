import { readFile } from "node:fs/promises";
import path from "node:path";
import { getPublicContent, listPublishedSlugs } from "../modules/content/content.service.js";
import { asyncHandler } from "../shared/utils/asyncHandler.js";

const site = "https://www.thaiscoletto.com.br";
const uuid = "[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}";
const profile = `pacientes/${uuid}(?:/(?:timeline|prontuario|consultas|documentos|plano|cadastro|portal))?`;
const workspace = new RegExp(`^/profissional/(?:area|v4)(?:/(?:agenda|pacientes|prontuarios|laudos|modelos|configuracoes|atendimento/[1-9][0-9]*|${profile}))?/?$`, "i");
const privatePaths = /^\/(?:admin|profissional|paciente|conta|para-psicologos)(?:\/|$)/i;
const basePaths = /^\/(?:admin(?:\/(?:login|equipe|modelos))?|conta(?:\/ativar)?|paciente(?:\/(?:login|ativar|consultas|laudos|perfil))?|profissional(?:\/(?:laudos|modelos|pacientes))?|para-psicologos)\/?$/i;
const legacyPatients = new RegExp(`^/profissional/pacientes/${uuid}/?$`, "i");
const escape = (text) => String(text).replace(/[&<>"']/g, (character) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[character]);

function articleHead(html, article, url) {
  const title = article.title + " | Thais Coletto";
  const values = {
    description: article.excerpt, "og:type": "article", "og:title": title, "og:description": article.excerpt,
    "og:url": url, "twitter:title": title, "twitter:description": article.excerpt
  };
  const structured = JSON.stringify({
    "@context": "https://schema.org", "@type": "Article", headline: article.title,
    description: article.excerpt, datePublished: article.publishedAt, mainEntityOfPage: url,
    author: { "@type": "Person", name: "Thais Coletto" }
  }).replace(/</g, "\\u003c");
  return html.replace(/<title>[^<]*<\/title>/, () => `<title>${escape(title)}</title>`)
    .replace(/(<link rel="canonical" href=")[^"]*/i, (_, prefix) => prefix + escape(url))
    .replace(/(<meta\s+(?:name|property)="([^"]+)"\s+content=")[^"]*/g,
      (tag, prefix, name) => name in values ? prefix + escape(values[name]) : tag)
    .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/,
      () => `<script type="application/ld+json">${structured}</script>`);
}

export function serveSite(app, frontendDistPath, staticFiles) {
  const index = path.join(frontendDistPath, "index.html");
  const noIndex = (res) => res.set("X-Robots-Tag", "noindex, nofollow");
  app.use((req, res, next) => {
    if (privatePaths.test(req.path)) noIndex(res);
    next();
  });
  app.get("/index.html", (req, res) => res.redirect(308, "/"));
  app.get("/sitemap.xml", asyncHandler(async (req, res) => {
    const articles = await listPublishedSlugs();
    const pages = [site + "/", ...articles.map((slug) => site + "/conteudos/" + encodeURIComponent(slug))];
    res.set("Cache-Control", "no-cache").type("xml").send(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${pages.map((url) => `\n  <url><loc>${escape(url)}</loc></url>`).join("")}
</urlset>`);
  }));
  app.use(staticFiles);
  app.get("/conteudos/:slug", asyncHandler(async (req, res) => {
    const article = await getPublicContent(req.params.slug);
    if (!article) {
      noIndex(res);
      return res.status(404).sendFile(index);
    }
    const url = site + "/conteudos/" + encodeURIComponent(article.slug);
    res.set("Cache-Control", "no-cache").type("html").send(articleHead(await readFile(index, "utf8"), article, url));
  }));
  app.get("*", (req, res) => {
    const route = req.path;
    if (route === "/" || basePaths.test(route) || workspace.test(route) || legacyPatients.test(route)) return res.sendFile(index);
    noIndex(res);
    if (path.posix.extname(route) || /^\/(?:assets|fonts|brand)\//.test(route) || !req.accepts("html")) {
      return res.status(404).type("text").send("Arquivo ou página não encontrado.");
    }
    return res.status(404).sendFile(index);
  });
}
