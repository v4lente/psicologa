import { fields } from "../clinical-documents/clinical.domain.js";
import { z, check, localDay, age } from "./common.js";

export const sections = ["header", ...fields.map(([id]) => id), "footer"];
const types = ["text", "long", "rich", "number", "date", "choice", "multiple"];
const field = z
  .object({
    key: z.string().regex(/^campo\.[a-z][a-z0-9_]{0,40}$/),
    label: z.string().trim().min(1).max(100),
    help: z.string().max(250).default(""),
    required: z.boolean(),
    type: z.enum(types),
    options: z.array(z.string().trim().min(1).max(100)).max(50).default([])
  })
  .refine((f) => !["choice", "multiple"].includes(f.type) || f.options.length > 0);
const item = z
  .object({
    type: z.string(),
    attrs: z.record(z.string(), z.unknown()).optional(),
    marks: z
      .array(
        z
          .object({
            type: z.enum(["bold", "italic", "underline", "textStyle"]),
            attrs: z
              .object({
                fontFamily: z.enum(["Helvetica", "Times", "Courier"]).nullish(),
                fontSize: z
                  .string()
                  .regex(/^(?:[89]|1\d|2[0-4])pt$/)
                  .nullish(),
                color: z
                  .string()
                  .regex(/^#[a-f\d]{6}$/i)
                  .nullish()
              })
              .strict()
              .optional()
          })
          .strict()
      )
      .max(4)
      .optional(),
    text: z.string().min(1).max(20000).optional(),
    content: z.array(z.unknown()).optional()
  })
  .strict();
const layout = {
  textAlign: z.enum(["left", "right", "justify", "center"]).nullish(),
  indent: z.number().int().min(0).max(5).default(0)
};
const attrs = {
  paragraph: z.object(layout),
  heading: z.object({ ...layout, level: z.number().int().min(1).max(3) }),
  image: z.object({ src: z.string().max(2000000), width: z.number().int().min(40).max(480) }),
  variable: z.object({ key: z.string().max(80) }),
  orderedList: z.object({ start: z.number().int().min(1).max(9999).default(1), type: z.null().optional() })
};
const inline = ["text", "hardBreak", "variable"],
  basic = ["paragraph", "heading", "bulletList", "orderedList"];
const allowed = {
  doc: [...basic, "image", "pageBreak", "table"],
  paragraph: inline,
  heading: inline,
  bulletList: ["listItem"],
  orderedList: ["listItem"],
  listItem: ["paragraph", "orderedList", "bulletList"],
  table: ["tableRow"],
  tableRow: ["tableCell", "tableHeader"],
  tableCell: ["paragraph"],
  tableHeader: ["paragraph"]
};
export async function cleanImage(src) {
  check(
    typeof src === "string" && /^data:image\/(png|jpeg|webp);base64,/.test(src) && src.length < 2000000,
    "Envie PNG, JPEG ou WebP de até 1,4 MB.",
    422
  );
  try {
    const { default: sharp } = await import("sharp");
    const image = sharp(Buffer.from(src.split(",")[1], "base64"), { limitInputPixels: 12000000 });
    check(["jpeg", "png", "webp"].includes((await image.metadata()).format));
    const data = await image
      .rotate()
      .resize({ width: 1100, height: 900, fit: "inside", withoutEnlargement: true })
      .png({ palette: true })
      .toBuffer();
    return "data:image/png;base64," + data.toString("base64");
  } catch {
    check(false, "Imagem inválida ou muito grande.", 422);
  }
}
function invalid(ok) {
  check(ok, "Verifique os campos, a formatação e os limites do modelo.", 422);
}
async function cleanNode(node, parent, context, depth = 0) {
  invalid(depth <= 9 && ++context.count <= 4000);
  const n = item.parse(node);
  if (context.clinical) invalid(!["table", "image", "variable", "pageBreak"].includes(n.type));
  if (n.type === "listItem") invalid(n.content?.[0]?.type === "paragraph");
  invalid(parent ? allowed[parent]?.includes(n.type) : n.type === "doc");
  const type = n.type;
  const result = { type };
  if (n.marks) {
    invalid(inline.includes(type));
    result.marks = n.marks;
  }
  if (type === "text") {
    invalid(n.text);
    result.text = n.text;
  }
  if (Object.hasOwn(attrs, type)) result.attrs = attrs[type].strict().parse(n.attrs || {});
  if (type === "variable") {
    invalid(context.keys.has(result.attrs.key));
    context.used.add(result.attrs.key);
  }
  if (type === "image") {
    invalid(++context.images <= 10);
    result.attrs.src = await cleanImage(result.attrs.src);
  }
  if (type === "pageBreak") invalid(!context.rich);
  if (type === "tableCell" || type === "tableHeader")
    invalid((n.attrs?.colspan ?? 1) === 1 && (n.attrs?.rowspan ?? 1) === 1);
  if (Object.hasOwn(allowed, type)) {
    if (!["paragraph", "heading"].includes(type)) invalid(n.content?.length);
    result.content = [];
    for (const child of n.content || [])
      result.content.push(await cleanNode(child, type, context, depth + 1));
    if (type === "tableRow") invalid(result.content.length <= 6);
    if (type === "table")
      invalid(result.content.every((r) => r.content.length === result.content[0].content.length));
  } else invalid(!n.content);
  return result;
}
export const sample = {
  "paciente.nome": "Ana Exemplo",
  "paciente.nascimento": "12/05/1995",
  "paciente.idade": "31",
  "paciente.cpf": "000.000.000-00",
  "paciente.escolaridade": "Ensino superior",
  "psicologo.nome": "Profissional fictício",
  "psicologo.crp": "00/00000",
  "psicologo.logo": "[Logotipo]",
  "consulta.data": "10/12/2026",
  "documento.data_emissao": "14/12/2026",
  "documento.cidade": "São Paulo"
};
export async function cleanClinicalText(input) {
  invalid(Buffer.byteLength(JSON.stringify(input ?? null)) <= 180000);
  return cleanNode(input, null, { count: 0, clinical: true });
}
export async function cleanTemplate(input) {
  const body = z
    .object({
      name: z.string().trim().min(2).max(140),
      category: z.string().trim().min(1).max(100),
      description: z.string().max(600).default(""),
      fields: z.array(field).max(60),
      sections: z.record(z.string(), z.unknown())
    })
    .parse(input);
  const keys = new Set([...Object.keys(sample), ...body.fields.map((f) => f.key)]);
  invalid(keys.size === Object.keys(sample).length + body.fields.length);
  const ctx = { keys, count: 0, images: 0, used: new Set() };
  const docs = {};
  for (const k of sections) docs[k] = await cleanNode(body.sections[k], null, ctx);
  invalid(body.fields.every((f) => ctx.used.has(f.key)));
  body.sections = docs;
  body.used = [...ctx.used];
  invalid(Buffer.byteLength(JSON.stringify(body)) <= 3000000);
  return body;
}
export async function cleanValues(template, values = {}) {
  const result = {};
  const ctx = { rich: true, count: 0, images: 10, keys: new Set() };
  for (const f of template.fields) {
    const v = values[f.key];
    if (v == null || v === "") continue;
    if (f.type === "rich") {
      result[f.key] = await cleanNode(v, null, ctx);
      continue;
    }
    if (f.type === "multiple") {
      result[f.key] = z.array(z.enum(f.options)).max(50).parse(v);
      continue;
    }
    result[f.key] = z.string().trim().max(10000).parse(v);
    if (f.type === "date") z.string().date().parse(v);
    if (f.type === "number") invalid(Number.isFinite(Number(v)));
    if (f.type === "choice") invalid(f.options.includes(v));
  }
  invalid(JSON.stringify(result).length <= 150000);
  return result;
}
export const br = (v) => (v ? v.split("-").reverse().join("/") : "");
export function systemValues(patient, profile, appointment, logo) {
  return {
    "paciente.nome": patient.socialName || patient.name,
    "paciente.nascimento": br(patient.birth),
    "paciente.cpf": patient.cpf,
    "paciente.escolaridade": patient.education,
    "psicologo.nome": profile.author,
    "psicologo.crp": profile.crp,
    "psicologo.logo": logo,
    "consulta.data": br(appointment?.date)
  };
}
export function textOf(node, values = {}) {
  if (node.type === "variable") return values[node.attrs.key] || "";
  if (node.type === "hardBreak") return "\n";
  return (
    node.text ||
    (node.content || [])
      .map((n) => textOf(n, values))
      .join(["paragraph", "heading"].includes(node.type) ? "" : "\n")
  );
}
export function resolveDocument(body, final = false) {
  const { snapshot, values = {}, city } = body;
  const { template, system, birth } = snapshot;
  const day = snapshot.issue || localDay();
  const vars = {
    ...system,
    "documento.cidade": city,
    "documento.data_emissao": br(day),
    "paciente.idade": String(age(birth, day))
  };
  const required = new Set(template.used.filter((k) => !k.startsWith("campo.")));
  for (const f of template.fields) {
    const v = values[f.key];
    vars[f.key] = !v
      ? ""
      : f.type === "rich"
        ? textOf(v)
        : f.type === "multiple"
          ? v.join(", ")
          : f.type === "date"
            ? br(v)
            : v;
    if (f.required) required.add(f.key);
  }
  if (final) {
    check(city, "Informe o local de emissão.", 422);
    for (const k of required)
      check(vars[k]?.trim(), "Preencha " + (template.fields.find((f) => f.key === k)?.label || k) + ".", 422);
    for (const [k, title] of fields)
      check(textOf(template.sections[k], vars).trim() || body[k], "Complete a seção " + title + ".", 422);
    snapshot.issue = day;
  }
  return vars;
}
