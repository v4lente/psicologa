import { db } from "../../config/db.js";
import { AppError } from "../../shared/errors/AppError.js";

function slugify(input) {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const visible = "published_at IS NOT NULL AND published_at <= UTC_TIMESTAMP()";
const published = "DATE_FORMAT(published_at, '%Y-%m-%dT%H:%i:%sZ') AS publishedAt";
const dto = (row) => ({ ...row, isFeatured: Boolean(row.isFeatured) });

function publicationDate({ publishNow, publishedAt }) {
  if (publishNow) return new Date().toISOString().slice(0, 19).replace("T", " ");
  if (!publishedAt) return publishedAt;
  const instant = new Date(Math.ceil(Date.parse(publishedAt) / 1000) * 1000);
  if (!Number.isFinite(instant.getTime()) || instant.getUTCFullYear() < 1000 || instant.getUTCFullYear() > 9999)
    throw new AppError("Data de publicação inválida.", 422);
  return instant.toISOString().slice(0, 19).replace("T", " ");
}

export async function listPublicContents() {
  const [rows] = await db.query(
    `SELECT id,title,slug,excerpt,is_featured AS isFeatured,${published}
     FROM contents WHERE ${visible} ORDER BY is_featured DESC,published_at DESC,id DESC LIMIT 12`
  );
  return rows.map(dto);
}

export async function getPublicContent(slug) {
  const [[row]] = await db.execute(
    `SELECT id,title,slug,excerpt,body,is_featured AS isFeatured,${published} FROM contents WHERE slug=? AND ${visible}`,
    [slug]
  );
  return row ? dto(row) : null;
}

export async function listPublishedSlugs() {
  const [rows] = await db.query(`SELECT slug FROM contents WHERE ${visible} ORDER BY id`);
  return rows.map(({ slug }) => slug);
}

export async function listAdminContents() {
  const [rows] = await db.query(
    `
      SELECT
        id,
        title,
        slug,
        excerpt,
        body,
        is_featured AS isFeatured,
        ${published},
        created_at AS createdAt
      FROM contents
      ORDER BY created_at DESC
    `
  );
  return rows.map(dto);
}

export async function createContent(payload) {
  const slug = slugify(payload.title) || "conteudo";
  const publishedAt = publicationDate(payload) ?? null;

  const [result] = await db.query(
    "INSERT INTO contents (title, slug, excerpt, body, is_featured, published_at) VALUES (?, ?, ?, ?, ?, ?)",
    [
      payload.title,
      slug,
      payload.excerpt,
      payload.body,
      payload.isFeatured ? 1 : 0,
      publishedAt
    ]
  );
  return { id: result.insertId };
}

export async function updateContent(id, payload) {
  const publishedAt = publicationDate(payload);
  const [result] = await db.query(
    `UPDATE contents SET title=?,excerpt=?,body=?,is_featured=COALESCE(?,is_featured),
       published_at=IF(?, ?, published_at),updated_at=NOW() WHERE id=?`,
    [
      payload.title,
      payload.excerpt,
      payload.body,
      payload.isFeatured ?? null,
      publishedAt !== undefined,
      publishedAt ?? null,
      id
    ]
  );
  if (result.affectedRows === 0) {
    throw new AppError("Conteudo nao encontrado", 404);
  }
}

export async function removeContent(id) {
  const [result] = await db.query("DELETE FROM contents WHERE id = ?", [id]);
  if (result.affectedRows === 0) {
    throw new AppError("Conteudo nao encontrado", 404);
  }
}
