/**
 * Validation rules for the customer card (organization).
 * Used by the server before anything is saved, and by the Excel import.
 * The database has the same limits as CHECK constraints, so data stays valid
 * even outside the app.
 */
import { z } from "zod";
import { parseDanishNumber, toSchemaNumber } from "@/lib/format";
import type { Locale } from "@/i18n/locales";
import type { Messages } from "@/i18n/messages";
import { issueText, vm } from "@/domain/validation";
import { COMPETITOR_STATUSES, resolveCompetitors } from "./competitors";
import { Constants } from "@/lib/supabase/database.types";

export const CURRENCIES = ["DKK", "EUR", "SEK", "NOK", "GBP"] as const;
export type Currency = (typeof CURRENCIES)[number];

export const WOOD_SPECIES = ["pine", "spruce"] as const;
export type WoodSpecies = (typeof WOOD_SPECIES)[number];

/** Empty text → null, otherwise trimmed text with a max length. */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, vm("maxChars", max))
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional()
    .transform((v) => v ?? null);

function optionalEnum<const T extends readonly [string, ...string[]]>(values: T) {
  return z
    .union([z.enum(values), z.literal("")])
    .nullable()
    .optional()
    .transform((v): T[number] | null => (v ? (v as T[number]) : null));
}

/** A number typed the Danish way ("1.250.000,50"). Empty → null. */
function optionalNumber(message: string, opts: { min?: number; integer?: boolean } = {}) {
  return z
    .union([z.string(), z.number()])
    .optional()
    .nullable()
    .transform((v) => (v === null || v === undefined || v === "" ? null : typeof v === "number" ? v : parseDanishNumber(v)))
    .refine(
      (v) =>
        v === null ||
        (Number.isFinite(v) &&
          Math.abs(v) < 1e13 &&
          (opts.min === undefined || v >= opts.min) &&
          (!opts.integer || Number.isInteger(v))),
      message,
    );
}

const currency = z
  .string()
  .nullable()
  .optional()
  .transform((v) => (v ? v.trim().toUpperCase() : "DKK"))
  .refine((v): v is Currency => (CURRENCIES as readonly string[]).includes(v), vm("chooseCurrency"));

const isoDate = z
  .string()
  .nullable()
  .optional()
  .refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), vm("invalidDate"))
  .transform((v) => (v ? v : null));

/**
 * Company registration number, stored as digits/capital letters only.
 * "DK 12 34 56 78" → "12345678", "BE 0123.456.789" → "0123456789".
 * A leading country code equal to the customer's country is removed.
 */
export function normalizeRegistrationNumber(input: string, country: string): string {
  let v = input.toUpperCase().replace(/[^0-9A-Z]/g, "");
  const cc = country.toUpperCase();
  if (cc.length === 2 && v.startsWith(cc) && /\d/.test(v.slice(2, 3))) v = v.slice(2);
  return v;
}

/** Adds https:// if the user typed "firma.dk". Only http(s) links are allowed. */
export function normalizeWebsite(input: string): string {
  const v = input.trim();
  if (v === "") return v;
  return /^https?:\/\//i.test(v) ? v : `https://${v}`;
}

/**
 * Validates and normalises a customer. The output is valid input again
 * (the server re-validates rows the browser already validated).
 */
export const organizationSchema = z
  .object({
    name: z.string().trim().min(1, vm("customerNameRequired")).max(200, vm("maxChars", 200)),
    status: z.enum(["prospect", "active", "inactive"], { message: vm("chooseStatus") }),
    customer_class: z.enum(["A", "B", "C"], { message: vm("chooseClass") }),
    account_manager_id: z.uuid({ message: vm("chooseManager") }),

    registration_number: z.string().nullable().optional().transform((v) => v ?? ""),
    customer_number: optionalText(50),
    /** The customer's number in Business Central (debitor no.). Sales figures are synced by it. */
    bc_customer_no: z
      .string()
      .nullable()
      .optional()
      .transform((v) => (v ?? "").trim().toUpperCase())
      .refine((v) => v.length <= 20, vm("maxChars", 20))
      .transform((v) => (v === "" ? null : v)),
    /** Parent company (koncern). */
    parent_organization_id: z
      .union([z.uuid({ message: vm("invalidParent") }), z.literal("")])
      .nullable()
      .optional()
      .transform((v) => (v ? v : null)),
    website: z
      .string()
      .nullable()
      .optional()
      .transform((v) => normalizeWebsite(v ?? ""))
      .refine((v) => v === "" || (z.url().safeParse(v).success && v.length <= 300), vm("invalidWebsite"))
      .transform((v) => (v === "" ? null : v)),

    street: optionalText(200),
    postal_code: optionalText(20),
    city: optionalText(100),
    country: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{2}$/, vm("chooseCountry"))
      .default("DK"),
    market: optionalText(100),

    main_phone: optionalText(50),
    general_email: z
      .string()
      .trim()
      .nullable()
      .optional()
      .refine((v) => !v || z.email().safeParse(v).success, vm("invalidEmail"))
      .transform((v) => (v ? v.toLowerCase() : null)),

    // The list of industries comes from the database (type public.industry).
    industry: optionalEnum([...Constants.public.Enums.industry]),
    lead_source: optionalEnum(["trade_fair", "inbound", "outbound", "referral", "other"]),
    employee_count: optionalNumber(vm("wholeNumber"), { min: 0, integer: true }),
    wood_species: z
      .union([z.string(), z.array(z.string())])
      .nullable()
      .optional()
      .transform((v) => (v === undefined || v === null ? [] : Array.isArray(v) ? v : v === "" ? [] : [v]))
      .refine((v) => v.every((w) => (WOOD_SPECIES as readonly string[]).includes(w)), vm("unknownWood"))
      .transform((v) => [...new Set(v)] as WoodSpecies[]),

    annual_potential_amount: optionalNumber(vm("amountEg", 250000), { min: 0 }),
    annual_potential_currency: currency,
    annual_potential_m3: optionalNumber(vm("numberEg", 1500), { min: 0 }),
    customer_turnover_amount: optionalNumber(vm("amountEg", 25000000), { min: 0 }),
    customer_turnover_currency: currency,
    /** Free-text note about suppliers ("Bemærkning om leverandører"). */
    current_suppliers: optionalText(2000),
    /** Competitors (fase 14). See src/domain/organizations/competitors.ts. */
    competitor_status: z
      .union([z.enum(COMPETITOR_STATUSES), z.literal("")])
      .nullable()
      .optional()
      .transform((v) => (v ? v : null)),
    competitor_ids: z
      .union([z.string(), z.array(z.string())])
      .nullable()
      .optional()
      .transform((v) => (v === undefined || v === null ? [] : Array.isArray(v) ? v : v === "" ? [] : [v]))
      .refine((v) => v.every((id) => z.uuid().safeParse(id).success), vm("unknownCompetitor"))
      .transform((v) => [...new Set(v)]),
    main_competitor_id: z
      .union([z.uuid({ message: vm("unknownCompetitor") }), z.literal("")])
      .nullable()
      .optional()
      .transform((v) => (v ? v : null)),
    own_production: z
      .union([z.string(), z.boolean()])
      .nullable()
      .optional()
      .transform((v) => v === true || v === "on" || v === "1" || v === "true"),
    customer_since: isoDate,

    sales_12m_amount: optionalNumber(vm("amount")),
    sales_24m_amount: optionalNumber(vm("amount")),
    sales_36m_amount: optionalNumber(vm("amount")),
    sales_12m_volume_m3: optionalNumber(vm("numberEg", 850), { min: 0 }),
    sales_currency: currency,
    sales_as_of: isoDate,

    key_info: optionalText(10000),

    visit_policy: z
      .union([z.enum(["follow_class", "none"]), z.literal("")])
      .nullable()
      .optional()
      .transform((v) => (v ? v : "follow_class")),
    visit_exemption_reason: optionalEnum(["low_potential", "remote_only", "geography", "customer_request", "other"]),
    visit_exemption_note: optionalText(1000),
    visit_review_on: isoDate,
  })
  .transform((o, ctx) => {
    if (o.visit_policy === "none" && !o.visit_exemption_reason) {
      ctx.addIssue({ code: "custom", path: ["visit_exemption_reason"], message: vm("chooseReason") });
    }
    if (o.visit_policy === "follow_class") {
      o = { ...o, visit_exemption_reason: null, visit_exemption_note: null, visit_review_on: null };
    }
    const competitors = resolveCompetitors(o);
    if (!competitors.ok) ctx.addIssue({ code: "custom", path: ["competitor_status"], message: vm(competitors.error) });
    else o = { ...o, ...competitors.value };
    const reg = o.registration_number ? normalizeRegistrationNumber(o.registration_number, o.country) : "";
    if (reg && reg.length > 30) {
      ctx.addIssue({ code: "custom", path: ["registration_number"], message: vm("maxChars", 30) });
    } else if (reg && o.country === "DK" && !/^\d{8}$/.test(reg)) {
      ctx.addIssue({ code: "custom", path: ["registration_number"], message: vm("cvrDigits") });
    }
    return { ...o, registration_number: reg || null };
  });

export type OrganizationInput = z.infer<typeof organizationSchema>;

/** Only "Vigtig info og aftaler" (quick edit on the card). */
export const keyInfoSchema = optionalText(10000);

/** The sales figures as one comparable string (to tell if they were changed by hand). */
export function salesFiguresKey(o: {
  sales_12m_amount: number | string | null;
  sales_24m_amount: number | string | null;
  sales_36m_amount: number | string | null;
  sales_12m_volume_m3: number | string | null;
  sales_currency: string;
  sales_as_of: string | null;
}): string {
  const n = (v: number | string | null) => (v === null || v === "" ? "" : String(Number(v)));
  return [n(o.sales_12m_amount), n(o.sales_24m_amount), n(o.sales_36m_amount), n(o.sales_12m_volume_m3), o.sales_currency, o.sales_as_of ?? ""].join("|");
}

/** Number fields on the customer form (typed in the user's own number format). */
export const organizationNumberFields = [
  "employee_count", "annual_potential_amount", "annual_potential_m3", "customer_turnover_amount",
  "sales_12m_amount", "sales_24m_amount", "sales_36m_amount", "sales_12m_volume_m3",
] as const;

/** Rewrites the given number fields from the user's format to the format the schemas read. */
export function withSchemaNumbers<T extends Record<string, unknown>>(values: T, locale: Locale, fields: readonly string[]): T {
  if (locale === "da") return values;
  const out: Record<string, unknown> = { ...values };
  for (const f of fields) if (typeof out[f] === "string") out[f] = toSchemaNumber(out[f] as string, locale);
  return out as T;
}

/**
 * Converts submitted form data into a plain object for the schema.
 * Fields that occur more than once (checkbox groups) become arrays.
 */
export function formDataToObject(formData: FormData): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value !== "string" || key.startsWith("$")) continue;
    const prev = out[key];
    out[key] = prev === undefined ? value : Array.isArray(prev) ? [...prev, value] : [prev, value];
  }
  return out;
}

export type FieldErrors = Partial<Record<string, string>>;

/** First error message per field, in the user's language. */
export function flattenErrors(error: z.ZodError, m: Messages): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "_form");
    if (!out[key]) out[key] = issueText(m, issue.message);
  }
  return out;
}
