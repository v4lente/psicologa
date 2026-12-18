import { z } from "zod";
import { isValidTime } from "../../shared/utils/time.js";

export const createAppointmentSchema = z.object({
  patientName: z.string().trim().max(120, "O nome deve ter até 120 caracteres.").min(3, "Informe um nome com pelo menos 3 caracteres."),
  email: z.string().trim().max(150, "O e-mail deve ter até 150 caracteres.").email("Informe um e-mail válido."),
  phone: z.string().trim().max(30, "O telefone deve ter até 30 caracteres.").min(8, "Informe um telefone com pelo menos 8 caracteres."),
  operationId: z.string().uuid().optional(),
  date: z.string().date("Informe uma data válida."),
  startTime: z
    .string()
    .refine((value) => isValidTime(value), "Horario deve seguir HH:MM")
});

export const updateAppointmentStatusSchema = z.object({
  status: z.enum(["scheduled", "confirmed", "cancelled", "completed"])
});
