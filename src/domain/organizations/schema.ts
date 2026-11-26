/**
 * Validation rules for the customer card (organization).
 * Used by the server before anything is saved. The database has the same
 * limits as CHECK constraints, so data stays valid even outside the app.
 */
import { z } from "zod";
import { parseDanishNumber } from "@/lib/format";

/** Empty text → null, otherwise trimmed text with a max length. */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Højst ${max} tegn`)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional()
    .transform((v) => v ?? null);

function optionalEnum<const T extends readonly [string, ...string[]]>(values: T) {
  return z
    .union([z.enum(values), z.literal("")])
    .optional()
    .transform((v): T[number] | null => (v ? (v as T[number]) : null));
}

/** Accepts "12345678", "DK12345678", "12 34 56 78". */
export function normalizeCvr(input: string): string {
  return input.replace(/\s|-/g, "").replace(/^DK/i, "");
}

/** Adds https:// if the user typed "firma.dk". Only http(s) links are allowed. */
export function normalizeWebsite(input: string): string {
  const v = input.trim();
  if (v === "") return v;
  return /^https?:\/\//i.test(v) ? v : `https://${v}`;
}

export const organizationSchema = z.object({
  name: z.string().trim().min(1, "Kundenavn skal udfyldes").max(200, "Højst 200 tegn"),
  status: z.enum(["prospect", "active", "inactive"], { message: "Vælg status" }),
  customer_class: z.enum(["A", "B", "C"], { message: "Vælg kundeklasse" }),
  account_manager_id: z.uuid({ message: "Vælg kundeansvarlig" }),

  cvr: z
    .string()
    .optional()
    .transform((v) => (v ? normalizeCvr(v) : ""))
    .refine((v) => v === "" || /^\d{8}$/.test(v), "CVR skal være 8 cifre")
    .transform((v) => (v === "" ? null : v)),
  customer_number: optionalText(50),
  website: z
    .string()
    .optional()
    .transform((v) => normalizeWebsite(v ?? ""))
    .refine((v) => v === "" || (z.url().safeParse(v).success && v.length <= 300), "Ugyldig webadresse")
    .transform((v) => (v === "" ? null : v)),

  street: optionalText(200),
  postal_code: optionalText(20),
  city: optionalText(100),
  country: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, "Vælg land")
    .default("DK"),
  market: optionalText(100),

  main_phone: optionalText(50),
  general_email: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || z.email().safeParse(v).success, "Ugyldig e-mailadresse")
    .transform((v) => (v ? v.toLowerCase() : null)),

  industry: optionalEnum(["window", "furniture", "diy", "stairs", "other"]),
  lead_source: optionalEnum(["trade_fair", "inbound", "outbound", "referral", "other"]),
  employee_count: z
    .string()
    .optional()
    .transform((v) => (v ? parseDanishNumber(v) : null))
    .refine((v) => v === null || (Number.isInteger(v) && v >= 0), "Skal være et helt tal")
    .transform((v) => v),

  annual_potential_dkk: z
    .string()
    .optional()
    .transform((v) => (v ? parseDanishNumber(v) : null))
    .refine((v) => v === null || (Number.isFinite(v) && v >= 0 && v < 1e12), "Skal være et beløb, fx 250.000")
    .transform((v) => v),
  current_suppliers: optionalText(2000),
  customer_since: z
    .string()
    .optional()
    .refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), "Ugyldig dato")
    .transform((v) => (v ? v : null)),

  key_info: optionalText(10000),
});

export type OrganizationInput = z.infer<typeof organizationSchema>;

/** Converts submitted form data into a plain object for the schema. */
export function formDataToObject(formData: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value === "string" && !key.startsWith("$")) out[key] = value;
  }
  return out;
}

export type FieldErrors = Partial<Record<string, string>>;

/** First error message per field, in Danish. */
export function flattenErrors(error: z.ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "_form");
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}
