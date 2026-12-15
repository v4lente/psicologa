import PDFDocument from "pdfkit";
import { fields } from "./clinical.domain.js";

export function markPreviewPage(doc, text) {
  doc.font("Helvetica-Bold").fontSize(9).fillColor("#982e40");
  const x = (doc.page.width - doc.widthOfString(text)) / 2;
  doc.text(text, x, 10, { lineBreak: false });
}

export function makeReportPdf(body, { author, crp, version, caseId, date = new Date(), draft = false }) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 54, bufferPages: true, info: { Title: "Laudo Psicológico" } });
    const chunks = [];
    doc.on("data", (chunk) => chunks.push(chunk)).on("end", () => resolve(Buffer.concat(chunks))).on("error", reject);
    doc.font("Helvetica-Bold").fontSize(22).fillColor("#481F48").text("Laudo Psicológico");
    doc.moveDown(.4).font("Helvetica").fontSize(10).fillColor("#4B4151")
      .text(`${author} | CRP ${crp} | Versão ${version}`)
      .text(`Referência: ${caseId}`).moveDown();
    for (const [key, title] of fields) {
      if (doc.y + 64 > doc.page.height - 54) doc.addPage();
      doc.font("Helvetica-Bold").fontSize(12).fillColor("#481F48").text(title);
      doc.moveDown(.25).font("Helvetica").fontSize(11).fillColor("#211C24").text(body[key], { lineGap: 3 }).moveDown();
    }
    const issueDate = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo" }).format(date);
    if (doc.y + 92 > doc.page.height - 54) doc.addPage();
    doc.moveDown().text(`${body.city}, ${issueDate}`)
      .moveDown().text(`${author} · CRP ${crp}`);
    const { start, count } = doc.bufferedPageRange();
    for (let i = start; i < start + count; i++) {
      doc.switchToPage(i);
      const bottom = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;
      doc.fontSize(9).fillColor("#4B4151").text(`Documento sigiloso · ${i + 1}/${count}`, 54, doc.page.height - 35, { lineBreak: false });
      if (draft) markPreviewPage(doc, "RASCUNHO — SEM ASSINATURA");
      doc.page.margins.bottom = bottom;
    }
    doc.end();
  });
}
