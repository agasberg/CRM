import { formatNumber } from "@/lib/format";
import type { Locale } from "@/i18n/locales";
import { organizationNumberFields } from "./schema";

type OrgLike = Record<string, unknown>;

const textFields = [
  "name", "status", "customer_class", "account_manager_id", "registration_number", "customer_number", "bc_customer_no", "parent_organization_id", "website",
  "street", "postal_code", "city", "country", "market", "main_phone", "general_email", "industry",
  "lead_source", "current_suppliers", "customer_since", "key_info", "annual_potential_currency",
  "customer_turnover_currency", "sales_currency", "sales_as_of",
  "visit_policy", "visit_exemption_reason", "visit_exemption_note", "visit_review_on",
  "competitor_status", "main_competitor_id",
] as const;

/** Converts a database row into form values (numbers in the user's format, wood species as a list). */
export function organizationToFormValues(org: OrgLike, locale: Locale = "da"): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = {};
  for (const f of textFields) {
    const value = org[f];
    if (value !== null && value !== undefined) out[f] = String(value);
  }
  for (const f of organizationNumberFields) {
    const value = org[f];
    if (value !== null && value !== undefined) out[f] = formatNumber(value as number, locale);
  }
  if (Array.isArray(org.wood_species)) out.wood_species = org.wood_species.map(String);
  if (Array.isArray(org.competitor_ids)) out.competitor_ids = org.competitor_ids.map(String);
  if (org.own_production === true) out.own_production = "on";
  return out;
}
