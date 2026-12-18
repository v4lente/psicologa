import { env } from "../../config/env.js";
import { z } from "zod";
const owner = (req) => (env.platform ? req.user.sub : null);
import { asyncHandler } from "../../shared/utils/asyncHandler.js";
import { availabilitySchema, dateQuerySchema } from "./availability.schema.js";
import {
  createAvailability,
  deleteAvailability,
  getBookingCalendar,
  getSlotsByDate,
  listAdminAvailabilities,
  listPublicAvailabilities,
  updateAvailability
} from "./availability.service.js";

export const listPublic = asyncHandler(async (req, res) => {
  const data = await listPublicAvailabilities();
  res.json(data);
});

export const listAdmin = asyncHandler(async (req, res) => {
  const data = await listAdminAvailabilities(owner(req));
  res.json(data);
});

export const create = asyncHandler(async (req, res) => {
  const payload = availabilitySchema.parse(req.body);
  const data = await createAvailability(payload, owner(req));
  res.status(201).json(data);
});

export const update = asyncHandler(async (req, res) => {
  const payload = availabilitySchema.parse(req.body);
  await updateAvailability(Number(req.params.id), payload, owner(req));
  res.status(204).send();
});

export const remove = asyncHandler(async (req, res) => {
  await deleteAvailability(Number(req.params.id), owner(req));
  res.status(204).send();
});

export const listSlots = asyncHandler(async (req, res) => {
  const { date } = dateQuerySchema.parse(req.query);
  const data = await getSlotsByDate(date, true);
  res.json(data);
});

export const bookingCalendar = asyncHandler(async (req, res) => {
  const { month } = z.object({ month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/) }).parse(req.query);
  res.json(await getBookingCalendar(month));
});
