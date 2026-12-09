/**
 * "Ret flere på én gang": the changes a user can make to many customers at once.
 * An empty field means "leave as it is".
 */
import { z } from "zod";
import type { Messages } from "@/i18n/messages";

type Errors = Messages["customers"]["bulk"]["errors"];

export const bulkMax = 2000;

/**
 * Competitors (fase 15). "add:<id>" and "remove:<id>" change one competitor and
 * keep the rest; the other choices replace the customer's answer.
 * Carried out by the database function public.bulk_set_competitors.
 */
export const COMPETITOR_BULK_ANSWERS = ["own", "unknown", "sole_supplier", "clear"] as const;
export type CompetitorBulkChange =
  | { action: "add" | "remove"; competitor: string }
  | { action: (typeof COMPETITOR_BULK_ANSWERS)[number]; competitor: null };

const uuidPattern = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const competitorChange = z.union([
  z.enum(COMPETITOR_BULK_ANSWERS),
  z.string().regex(new RegExp(`^(add|remove):${uuidPattern}$`, "i")),
]);

export function parseCompetitorChange(value: string): CompetitorBulkChange | null {
  if (!value) return null;
  const [action, competitor] = value.split(":");
  if (action === "add" || action === "remove") return { action, competitor };
  return { action: action as (typeof COMPETITOR_BULK_ANSWERS)[number], competitor: null };
}

type FieldChanges = Partial<{
  account_manager_id: string; customer_class: "A" | "B" | "C"; status: "prospect" | "active" | "inactive"; market: string;
}>;

const keep = z.literal("");
export const bulkEditSchema = (e: Errors) => z
  .object({
    account_manager_id: z.union([keep, z.uuid({ message: e.pickManager })]),
    customer_class: z.union([keep, z.enum(["A", "B", "C"])]),
    status: z.union([keep, z.enum(["prospect", "active", "inactive"])]),
    market: z.string().trim().max(100, e.max100),
    competitor: z.union([keep, competitorChange]).optional().default(""),
  })
  .transform(({ competitor, ...v }) => ({
    fields: Object.fromEntries(Object.entries(v).filter(([, x]) => x !== "")) as FieldChanges,
    competitor: parseCompetitorChange(competitor),
  }))
  .refine((v) => Object.keys(v.fields).length > 0 || v.competitor !== null, e.pickChange);

export const bulkIdsSchema = (e: Errors) => z.array(z.uuid()).min(1, e.pickCustomer).max(bulkMax, e.maxCustomers(bulkMax));
