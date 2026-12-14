import { z } from "zod";
import { isValidTime } from "../../shared/utils/time.js";

export const createAppointmentSchema = z.object({
  patientName: z.string().trim().max(120).min(3, "Nome e obrigatorio"),
  email: z.string().trim().max(150).email("Email invalido"),
  phone: z.string().trim().max(30).min(8, "Telefone invalido"),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data deve ser YYYY-MM-DD"),
  startTime: z
    .string()
    .refine((value) => isValidTime(value), "Horario deve seguir HH:MM")
});

export const updateAppointmentStatusSchema = z.object({
  status: z.enum(["scheduled", "confirmed", "cancelled", "completed"])
});
