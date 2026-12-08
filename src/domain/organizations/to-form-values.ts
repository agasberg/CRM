import { formatNumber } from "@/lib/format";

type OrgLike = Record<string, unknown>;

const textFields = [
  "name", "status", "customer_class", "account_manager_id", "registration_number", "customer_number", "bc_customer_no", "parent_organization_id", "website",
  "street", "postal_code", "city", "country", "market", "main_phone", "general_email", "industry",
  "lead_source", "current_suppliers", "customer_since", "key_info", "annual_potential_currency",
  "customer_turnover_currency", "sales_currency", "sales_as_of",
  "visit_policy", "visit_exemption_reason", "visit_exemption_note", "visit_review_on",
] as const;

const numberFields = [
  "employee_count", "annual_potential_amount", "annual_potential_m3", "customer_turnover_amount",
  "sales_12m_amount", "sales_24m_amount", "sales_36m_amount", "sales_12m_volume_m3",
] as const;

/** Converts a database row into form values (numbers in Danish format, wood species as a list). */
export function organizationToFormValues(org: OrgLike): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = {};
  for (const f of textFields) {
    const value = org[f];
    if (value !== null && value !== undefined) out[f] = String(value);
  }
  for (const f of numberFields) {
    const value = org[f];
    if (value !== null && value !== undefined) out[f] = formatNumber(value as number);
  }
  if (Array.isArray(org.wood_species)) out.wood_species = org.wood_species.map(String);
  return out;
}
