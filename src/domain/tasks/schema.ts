/** Validation for reminders ("påmindelser"). */
import { z } from "zod";
import { isoDate } from "@/domain/shared";

export const TASK_TYPES = ["reminder", "call", "email", "quote", "other"] as const;

export const taskSchema = z.object({
  type: z.enum(TASK_TYPES, { message: "Vælg type" }),
  due_on: isoDate,
  due_time: z
    .string()
    .nullable()
    .optional()
    .refine((v) => !v || /^([01]\d|2[0-3]):[0-5]\d$/.test(v), "Ugyldigt klokkeslæt")
    .transform((v) => (v ? v : null)),
  note: z.string().trim().min(1, "Skriv hvad du skal gøre").max(2000, "Højst 2000 tegn"),
  contact_id: z
    .union([z.uuid(), z.literal("")])
    .nullable()
    .optional()
    .transform((v) => (v ? v : null)),
});

export type TaskInput = z.infer<typeof taskSchema>;

/**
 * A reminder made from the front page: the customer is optional.
 * Without a customer it is a private reminder that only its owner can see.
 */
export const frontPageTaskSchema = taskSchema.extend({
  organization_id: z
    .union([z.uuid({ message: "Ukendt kunde" }), z.literal("")])
    .nullable()
    .optional()
    .transform((v) => (v ? v : null)),
});

/** Which interaction a completed reminder is logged as. */
export const taskToInteraction = { reminder: "other", call: "phone", email: "email", quote: "email", other: "other" } as const;
