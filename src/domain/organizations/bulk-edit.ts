/**
 * "Ret flere på én gang": the changes a user can make to many customers at once.
 * An empty field means "leave as it is".
 */
import { z } from "zod";
import type { Messages } from "@/i18n/messages";

type Errors = Messages["customers"]["bulk"]["errors"];

export const bulkMax = 2000;

const keep = z.literal("");
export const bulkEditSchema = (e: Errors) => z
  .object({
    account_manager_id: z.union([keep, z.uuid({ message: e.pickManager })]),
    customer_class: z.union([keep, z.enum(["A", "B", "C"])]),
    status: z.union([keep, z.enum(["prospect", "active", "inactive"])]),
    market: z.string().trim().max(100, e.max100),
  })
  .transform((v) => Object.fromEntries(Object.entries(v).filter(([, x]) => x !== "")) as Partial<{
    account_manager_id: string; customer_class: "A" | "B" | "C"; status: "prospect" | "active" | "inactive"; market: string;
  }>)
  .refine((v) => Object.keys(v).length > 0, e.pickChange);

export const bulkIdsSchema = (e: Errors) => z.array(z.uuid()).min(1, e.pickCustomer).max(bulkMax, e.maxCustomers(bulkMax));
