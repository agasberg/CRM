import "server-only";
import { appConfig } from "@/config/app";
import { createClient } from "@/lib/supabase/server";
import { escapeLike, quoteFilterValue, sortColumns, visitFilters, type ListParams } from "@/domain/organizations/list-params";
import type { Database } from "@/lib/supabase/database.types";
import { exportColumns, type ExportRow } from "@/domain/organizations/excel-export";

/** Columns the customer list needs (keeps the response small). */
const listColumns =
  "id, name, city, status, customer_class, market, account_manager_id, account_manager_name, last_physical_visit_on, next_visit_on, next_visit_source, visit_state, planned_after_due, due_by_class_on, open_opportunity_count, sales_12m_amount, sales_24m_amount, sales_36m_amount, sales_12m_volume_m3, sales_currency";

export async function listOrganizations(params: ListParams) {
  const supabase = await createClient();
  const from = (params.side - 1) * appConfig.pageSize;

  // With a search, also fetch search_text to tell rows found only in the timeline.
  let query = supabase.from("organization_overview").select(params.q ? `${listColumns}, search_text` : listColumns, { count: "exact" });

  query = applyListFilters(query, params);
  query = query.order("name", { ascending: true }).range(from, from + appConfig.pageSize - 1);

  const { data, count, error } = await query;
  if (error) throw new Error(`Kunne ikke hente kunder: ${error.message}`);
  const needle = params.q.toLowerCase();
  const rows = ((data ?? []) as unknown as (ListRow & { search_text?: string | null })[]).map(({ search_text, ...row }) => ({
    ...row,
    /** True when the search matched only the timeline (minutes, notes, e-mails). */
    found_in_timeline: Boolean(params.q) && !(search_text ?? "").includes(needle),
  }));
  return { rows, total: count ?? 0 };
}

/**
 * Search, filters and sort order from the customer list's URL.
 * Shared by the list and the Excel export, so the export always matches what is shown.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the query builder's generic type differs per select()
export function applyListFilters<Q extends { or: any; eq: any; in: any; order: any }>(query: Q, params: ListParams): Q {
  let q = query;
  if (params.q) {
    const pattern = quoteFilterValue(`%${escapeLike(params.q.toLowerCase())}%`);
    q = q.or(`search_text.ilike.${pattern},timeline_text.ilike.${pattern}`);
  }
  if (params.ansvarlig) q = q.eq("account_manager_id", params.ansvarlig);
  if (params.klasse) q = q.eq("customer_class", params.klasse as "A" | "B" | "C");
  if (params.status) q = q.eq("status", params.status as "prospect" | "active" | "inactive");
  if (params.marked) q = q.eq("market", params.marked);
  if (params.besoeg) q = q.in("visit_state", [...visitFilters[params.besoeg]]);

  const ascending = params.retning === "asc";
  q = q.order(sortColumns[params.sort], { ascending, nullsFirst: false });
  if (params.sort === "besoeg") q = q.order("next_visit_on", { ascending: true, nullsFirst: false });
  return q;
}

type ListRow = Pick<
  Database["public"]["Views"]["organization_overview"]["Row"],
  | "id" | "name" | "city" | "status" | "customer_class" | "market" | "account_manager_id" | "account_manager_name"
  | "last_physical_visit_on" | "next_visit_on" | "next_visit_source" | "visit_state" | "planned_after_due" | "due_by_class_on"
  | "open_opportunity_count" | "sales_12m_amount" | "sales_24m_amount" | "sales_36m_amount" | "sales_12m_volume_m3" | "sales_currency"
>;

export type OrganizationListRow = Awaited<ReturnType<typeof listOrganizations>>["rows"][number];

export async function getOrganization(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.from("organization_overview").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(`Kunne ikke hente kunden: ${error.message}`);
  return data;
}

export type OrganizationDetail = NonNullable<Awaited<ReturnType<typeof getOrganization>>>;

/** Active users, for "Kundeansvarlig" dropdowns and names. */
export async function listUsers() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("app_users")
    .select("id, full_name, is_active")
    .order("full_name");
  if (error) throw new Error(`Kunne ikke hente brugere: ${error.message}`);
  return data ?? [];
}

/** Distinct markets already used, for suggestions and the market filter. */
export async function listMarkets(): Promise<string[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("organizations").select("market").not("market", "is", null).limit(5000);
  return [...new Set((data ?? []).map((r) => r.market).filter((m): m is string => !!m))].sort((a, b) =>
    a.localeCompare(b, "da"),
  );
}

/** Customers to choose from in "Ny opgave" on the front page (the user's own first). */
export async function listCustomerChoices(userId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("organizations")
    .select("id, name, account_manager_id")
    .is("deleted_at", null)
    .order("name")
    .limit(5000);
  if (error) throw new Error(`Kunne ikke hente kunder: ${error.message}`);
  return (data ?? []).map((o) => ({ id: o.id, name: o.name, mine: o.account_manager_id === userId }));
}

/** All customers matching the list's search and filters, for the Excel export (in pages of 1000). */
export async function listOrganizationsForExport(params: ListParams, max = 20000): Promise<ExportRow[]> {
  const supabase = await createClient();
  const out: ExportRow[] = [];
  const pageSize = 1000;
  for (let from = 0; from < max; from += pageSize) {
    let query = supabase.from("organization_overview").select(exportColumns.join(", "));
    query = applyListFilters(query, params).order("name", { ascending: true }).order("id").range(from, from + pageSize - 1);
    const { data, error } = await query;
    if (error) throw new Error(`Kunne ikke hente kunder: ${error.message}`);
    const rows = (data ?? []) as unknown as ExportRow[];
    out.push(...rows);
    if (rows.length < pageSize) break;
  }
  return out;
}
