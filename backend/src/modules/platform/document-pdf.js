import PDFDocument from "pdfkit";
import { markPreviewPage } from "../clinical-documents/clinical.pdf.js";
import { fields } from "../clinical-documents/clinical.domain.js";
import { check } from "./common.js";
import { resolveDocument, sample } from "./document.js";

function style(marks = [], base = {}) {
  const has = (type) => marks.some((m) => m.type === type);
  const {
    fontFamily: family = "Helvetica",
    fontSize,
    color
  } = marks.find((m) => m.type === "textStyle")?.attrs || {};
  const bold = has("bold") || base.bold,
    italic = has("italic");
  const face = family || "Helvetica",
    variant = (bold ? "Bold" : "") + (italic ? (face === "Times" ? "Italic" : "Oblique") : "");
  return {
    font: face + (variant ? "-" + variant : face === "Times" ? "-Roman" : ""),
    size: parseInt(fontSize) || base.size || 11,
    color: color || base.color || "#272032",
    underline: has("underline")
  };
}
export function templatePdf(body, version = 1, mode = "final") {
  const preview = mode === "sample";
  const { template } = body.snapshot;
  const vars = preview
    ? { ...sample, ...Object.fromEntries(template.fields.map((f) => [f.key, "[" + f.label + "]"])) }
    : resolveDocument(body);
  return new Promise((resolve, reject) => {
    const d = new PDFDocument({
      size: "A4",
      margin: 0,
      bufferPages: true,
      info: { Title: "Laudo Psicológico" }
    });
    const chunks = [];
    d.on("data", (c) => chunks.push(c))
      .on("end", () => resolve(Buffer.concat(chunks)))
      .on("error", reject);
    const pictures = new Map();
    const left = 54,
      width = 487;
    let y = 0,
      bottom = 842,
      measuring = false,
      band = false,
      limit = 0;
    const pages = () => d.bufferedPageRange().count;
    function page() {
      check(!band && pages() < 100, "Reduza o conteúdo do documento ou das margens.", 422);
      d.addPage();
      y = 108;
    }
    function space(height) {
      if (y + height > bottom) page();
    }
    function select(s) {
      d.font(s.font).fontSize(s.size).fillColor(s.color);
    }
    function image(src, x, w, desired) {
      if (!pictures.has(src)) pictures.set(src, d.openImage(Buffer.from(src.split(",")[1], "base64")));
      const pic = pictures.get(src);
      const scale = Math.min(w / pic.width, desired / pic.width, (band ? 45 : 380) / pic.height);
      const height = pic.height * scale;
      space(height);
      if (!measuring) d.image(pic, x, y, { width: pic.width * scale });
      y += height + 5;
    }
    function paragraph(nodes, x, w, align = "left", base = {}) {
      let line = [],
        len = 0;
      function flush(last = true) {
        const h = Math.max(12, ...line.map((i) => i.s.size)) * 1.32;
        space(h);
        let pos = x + (align === "right" ? w - len : align === "center" ? (w - len) / 2 : 0);
        const gaps = line.filter((t) => t.word === " ").length;
        for (const t of line) {
          select(t.s);
          if (!measuring) d.text(t.word, pos, y, { lineBreak: false, underline: t.s.underline });
          pos += t.size + (align === "justify" && !last && gaps && t.word === " " ? (w - len) / gaps : 0);
        }
        y += h;
        line = [];
        len = 0;
      }
      function append(word, s) {
        check(++limit <= 70000, "Documento muito extenso.", 422);
        select(s);
        const size = d.widthOfString(word);
        if (len + size > w && line.length) flush(false);
        if (size > w && word.length > 2) {
          for (const ch of word) append(ch, s);
          return;
        }
        if (!line.length && word === " ") return;
        len += size;
        line.push({ s, size, word });
      }
      for (const n of nodes) {
        const key = n.attrs?.key;
        const rich = body.values?.[key];
        if (key && rich?.type === "doc") {
          if (line.length) flush();
          blocks(rich.content, x, w);
          continue;
        }
        const text = key ? vars[key] || "" : n.type === "hardBreak" ? "\n" : n.text;
        check(text !== undefined, "Verifique o texto do modelo.", 422);
        if (key === "psicologo.logo" && text.startsWith("data:")) {
          if (line.length) flush();
          image(text, x, w, 96);
          continue;
        }
        const s = style(n.marks, base);
        for (const word of text.split(/(\n|[^\S\n]+)/).filter(Boolean)) {
          if (word === "\n") flush();
          else append(word.trim() ? word : " ", s);
        }
      }
      if (line.length || !nodes.length) flush();
      y += 4;
    }
    function plain(text, base) {
      paragraph([{ text }], left, width, "left", base);
    }
    function blocks(nodes, x = left, w = width) {
      for (const n of nodes) {
        const a = n.attrs || {},
          children = n.content || [],
          indent = Math.min((a.indent || 0) * 16, w / 3);
        if (n.type === "pageBreak") {
          page();
          continue;
        }
        if (n.type === "image") {
          image(a.src, x, w, a.width);
          continue;
        }
        if (n.type === "table") {
          for (const row of children) {
            // Lay out cells together so a row is never split across pages.
            const cells = row.content,
              cellWidth = w / cells.length;
            const render = (measure) => {
              const top = y;
              let maxY = y;
              for (const [i, cell] of cells.entries()) {
                y = top + 5;
                const pos = x + i * cellWidth;
                for (const p of cell.content)
                  paragraph(p.content || [], pos + 5, cellWidth - 10, p.attrs?.textAlign, {
                    bold: cell.type === "tableHeader",
                    size: 10
                  });
                maxY = Math.max(maxY, y);
              }
              y = maxY + 3;
              if (!measure)
                for (let i = 0; i < cells.length; i++)
                  d.rect(x + i * cellWidth, top, cellWidth, y - top).stroke("#aea0ae");
            };
            const top = y,
              oldBottom = bottom;
            bottom = Infinity;
            measuring = true;
            render(true);
            measuring = false;
            bottom = oldBottom;
            const height = y - top;
            y = top;
            check(height <= 620, "Divida linhas de tabela muito longas.", 422);
            space(height);
            render(false);
          }
          y += 6;
          continue;
        }
        if (n.type === "bulletList" || n.type === "orderedList") {
          for (const [i, item] of children.entries()) {
            space(24);
            if (!measuring)
              d.font("Helvetica")
                .fontSize(10)
                .fillColor("#272032")
                .text(n.type === "bulletList" ? "•" : i + a.start + ".", x, y, { lineBreak: false });
            blocks(item.content, x + 18, w - 18);
          }
          continue;
        }
        paragraph(
          children,
          x + indent,
          w - indent,
          a.textAlign,
          n.type === "heading" ? { bold: true, size: 20 - a.level * 2 } : {}
        );
      }
    }
    y = 108;
    bottom = 742;
    plain(preview ? "Prévia fictícia · Laudo Psicológico" : "Laudo Psicológico", {
      bold: true,
      size: 20,
      color: "#632153"
    });
    plain(vars["psicologo.nome"] + " · CRP " + vars["psicologo.crp"] + " · v" + version, { size: 10 });
    for (const [key, title] of fields) {
      y += 10;
      space(48);
      plain(title, { bold: true, size: 13, color: "#632153" });
      blocks(template.sections[key].content);
      if (body[key]) plain(body[key]);
    }
    space(65);
    y += 14;
    plain(vars["documento.cidade"] + ", " + vars["documento.data_emissao"]);
    plain(vars["psicologo.nome"] + " · CRP " + vars["psicologo.crp"]);
    band = true;
    const count = pages();
    for (let i = 0; i < count; i++) {
      d.switchToPage(i);
      y = 27;
      bottom = 100;
      blocks(template.sections.header.content);
      y = 751;
      bottom = 808;
      blocks(template.sections.footer.content);
      d.font("Helvetica")
        .fontSize(9)
        .fillColor("#5c5160")
        .text("Documento sigiloso · " + (i + 1) + "/" + count, left, 814, { lineBreak: false });
      if (mode === "draft") markPreviewPage(d, "RASCUNHO — SEM ASSINATURA");
      if (preview) markPreviewPage(d, "PRÉVIA FICTÍCIA");
    }
    d.end();
  });
}
