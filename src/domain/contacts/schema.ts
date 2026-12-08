/** Validation for contact persons. */
import { z } from "zod";
import { checkbox, optionalText } from "@/domain/shared";
import { vm } from "@/domain/validation";

export const contactSchema = z.object({
  full_name: z.string().trim().min(1, vm("nameRequired")).max(200, vm("maxChars", 200)),
  title: optionalText(200),
  department: optionalText(200),
  email: z
    .string()
    .trim()
    .nullable()
    .optional()
    .refine((v) => !v || z.email().safeParse(v).success, vm("invalidEmail"))
    .transform((v) => (v ? v.toLowerCase() : null)),
  phone: optionalText(50),
  mobile: optionalText(50),
  buying_role: z
    .union([z.enum(["decision_maker", "influencer", "user"]), z.literal("")])
    .nullable()
    .optional()
    .transform((v) => (v ? v : null)),
  is_primary: checkbox,
  has_left: checkbox,
  notes: optionalText(10000),
});

export type ContactInput = z.infer<typeof contactSchema>;
