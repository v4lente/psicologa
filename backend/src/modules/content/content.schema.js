import { z } from "zod";

export const contentSchema = z.object({
  title: z.string().trim().min(5, "Título obrigatório").max(180),
  excerpt: z.string().trim().min(10, "Resumo obrigatório").max(320),
  body: z.string().min(30, "Conteúdo obrigatório").refine((value) => Buffer.byteLength(value, "utf8") <= 65535,
    "O texto excede o tamanho máximo de publicação."),
  isFeatured: z.boolean().optional(),
  publishedAt: z.string()
    .transform((value) => value.replace(/([+-]\d{2})(\d{2})$/, "$1:$2"))
    .pipe(z.iso.datetime({ offset: true })).nullable().optional(),
  publishNow: z.literal(true).optional()
}).refine(({ publishedAt, publishNow }) => !publishNow || publishedAt === undefined,
  { path: ["publishedAt"], message: "Escolha uma ação de publicação." });
