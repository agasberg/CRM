import { formatNumber } from "@/lib/format";

type OrgLike = Record<string, unknown>;

const fields = [
  "name", "status", "customer_class", "account_manager_id", "cvr", "customer_number", "website",
  "street", "postal_code", "city", "country", "market", "main_phone", "general_email", "industry",
  "lead_source", "employee_count", "annual_potential_dkk", "current_suppliers", "customer_since", "key_info",
] as const;

/** Converts a database row into form field strings (numbers in Danish format). */
export function organizationToFormValues(org: OrgLike): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of fields) {
    const value = org[f];
    if (value === null || value === undefined) continue;
    out[f] = f === "annual_potential_dkk" || f === "employee_count" ? formatNumber(value as number) : String(value);
  }
  return out;
}
