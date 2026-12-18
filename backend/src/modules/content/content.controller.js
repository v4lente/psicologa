import { asyncHandler } from "../../shared/utils/asyncHandler.js";
import { contentSchema } from "./content.schema.js";
import { AppError } from "../../shared/errors/AppError.js";
import {
  createContent,
  getPublicContent,
  listAdminContents,
  listPublicContents,
  removeContent,
  updateContent
} from "./content.service.js";

export const listPublic = asyncHandler(async (req, res) => {
  const data = await listPublicContents();
  res.set("Cache-Control", "no-cache").json(data);
});

export const detailPublic = asyncHandler(async (req, res) => {
  const content = await getPublicContent(req.params.slug);
  if (!content) throw new AppError("Conteúdo não encontrado.", 404);
  res.set("Cache-Control", "no-cache").json(content);
});

export const listAdmin = asyncHandler(async (req, res) => {
  const data = await listAdminContents();
  res.json(data);
});

export const create = asyncHandler(async (req, res) => {
  const payload = contentSchema.parse(req.body);
  const data = await createContent(payload);
  res.status(201).json(data);
});

export const update = asyncHandler(async (req, res) => {
  const payload = contentSchema.parse(req.body);
  await updateContent(Number(req.params.id), payload);
  res.status(204).send();
});

export const remove = asyncHandler(async (req, res) => {
  await removeContent(Number(req.params.id));
  res.status(204).send();
});
