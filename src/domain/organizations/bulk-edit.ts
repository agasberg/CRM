/**
 * "Ret flere på én gang": the changes a user can make to many customers at once.
 * An empty field means "leave as it is".
 */
import { z } from "zod";

export const bulkMax = 2000;

const keep = z.literal("");
export const bulkEditSchema = z
  .object({
    account_manager_id: z.union([keep, z.uuid({ message: "Vælg en kundeansvarlig" })]),
    customer_class: z.union([keep, z.enum(["A", "B", "C"])]),
    status: z.union([keep, z.enum(["prospect", "active", "inactive"])]),
    market: z.string().trim().max(100, "Højst 100 tegn"),
  })
  .transform((v) => Object.fromEntries(Object.entries(v).filter(([, x]) => x !== "")) as Partial<{
    account_manager_id: string; customer_class: "A" | "B" | "C"; status: "prospect" | "active" | "inactive"; market: string;
  }>)
  .refine((v) => Object.keys(v).length > 0, "Vælg mindst én ændring.");

export const bulkIdsSchema = z.array(z.uuid()).min(1, "Vælg mindst én kunde.").max(bulkMax, `Højst ${bulkMax} kunder ad gangen.`);
