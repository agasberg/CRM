/**
 * Sales cases (pipeline) – the business rules.
 *
 *  Lead           Unclear dialogue. No amount needed.
 *  Salgsmulighed  A real quote exists: amount, quote date and expected close date are required.
 *  Afsluttet      Outcome required:
 *                   Vundet     – close date and final amount (defaults to the quoted amount)
 *                   Tabt       – reason required (customer chose another or said no)
 *                   Annulleret – reason required (the case lapsed)
 *  No probability and no weighted value.
 *
 * The database enforces the same rules with CHECK constraints (sales_cases).
 */
import { z } from "zod";
import { parseDanishNumber } from "@/lib/format";
import { CURRENCIES } from "@/domain/organizations/schema";

export const SALES_STAGES = ["lead", "opportunity", "closed"] as const;
export const SALES_OUTCOMES = ["won", "lost", "cancelled"] as const;
export type SalesStage = (typeof SALES_STAGES)[number];
export type SalesOutcome = (typeof SALES_OUTCOMES)[number];

const date = z
  .string()
  .nullable()
  .optional()
  .refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), "Ugyldig dato")
  .transform((v) => (v ? v : null));

const amount = z
  .union([z.string(), z.number()])
  .nullable()
  .optional()
  .transform((v) => (v === null || v === undefined || v === "" ? null : typeof v === "number" ? v : parseDanishNumber(v)))
  .refine((v) => v === null || (Number.isFinite(v) && v >= 0 && v < 1e13), "Skal være et beløb, fx 250.000");

const uuidOrNull = z
  .union([z.uuid(), z.literal("")])
  .nullable()
  .optional()
  .transform((v) => (v ? v : null));

export const salesCaseSchema = z
  .object({
    title: z.string().trim().min(1, "Titel skal udfyldes").max(200, "Højst 200 tegn"),
    organization_id: z.uuid({ message: "Vælg kunde" }),
    contact_id: uuidOrNull,
    owner_id: z.uuid({ message: "Vælg ejer" }),
    stage: z.enum(SALES_STAGES, { message: "Vælg fase" }),
    outcome: z
      .union([z.enum(SALES_OUTCOMES), z.literal("")])
      .nullable()
      .optional()
      .transform((v) => (v ? v : null)),
    outcome_reason: z
      .string()
      .trim()
      .max(2000, "Højst 2000 tegn")
      .nullable()
      .optional()
      .transform((v) => (v ? v : null)),
    amount,
    currency: z
      .union([z.enum(CURRENCIES, { message: "Vælg valuta" }), z.literal("")])
      .nullable()
      .optional()
      .transform((v) => v || "DKK"),
    quote_date: date,
    expected_close_date: date,
    closed_on: date,
    final_amount: amount,
    notes: z
      .string()
      .trim()
      .max(10000, "Højst 10000 tegn")
      .nullable()
      .optional()
      .transform((v) => (v ? v : null)),
  })
  .transform((c, ctx) => {
    const need = (field: keyof typeof c, message: string) => {
      if (c[field] === null || c[field] === undefined) ctx.addIssue({ code: "custom", path: [field], message });
    };
    if (c.stage === "opportunity") {
      need("amount", "Beløb er påkrævet for en salgsmulighed");
      need("quote_date", "Dato for tilbud er påkrævet");
      need("expected_close_date", "Forventet lukkedato er påkrævet");
    }
    if (c.stage === "closed") {
      need("outcome", "Vælg udfald");
      need("closed_on", "Afslutningsdato er påkrævet");
      if (c.outcome === "won") need("final_amount", "Endeligt beløb er påkrævet ved Vundet");
      if (c.outcome === "lost" || c.outcome === "cancelled") need("outcome_reason", "Skriv en kort årsag");
      return c;
    }
    // Open cases have no outcome (re-opening clears it).
    return { ...c, outcome: null, outcome_reason: null, closed_on: null, final_amount: null };
  });

export type SalesCaseInput = z.infer<typeof salesCaseSchema>;

/** Which extra fields a move to `stage` (and `outcome`) needs. Used by the move dialog. */
export function requiredForMove(stage: SalesStage, outcome: SalesOutcome | null): string[] {
  if (stage === "opportunity") return ["amount", "quote_date", "expected_close_date"];
  if (stage === "closed") {
    if (outcome === "won") return ["closed_on", "final_amount"];
    if (outcome === "lost" || outcome === "cancelled") return ["closed_on", "outcome_reason"];
    return ["outcome"];
  }
  return [];
}
