import "server-only";
import { appConfig } from "@/config/app";
import { createClient } from "@/lib/supabase/server";
import { escapeLike, sortColumns, visitFilters, type ListParams } from "@/domain/organizations/list-params";

/** Columns the customer list needs (keeps the response small). */
const listColumns =
  "id, name, city, status, customer_class, market, account_manager_id, account_manager_name, last_physical_visit_on, next_visit_on, next_visit_source, visit_state, open_opportunity_count, sales_12m_amount, sales_24m_amount, sales_36m_amount, sales_12m_volume_m3, sales_currency";

export async function listOrganizations(params: ListParams) {
  const supabase = await createClient();
  const from = (params.side - 1) * appConfig.pageSize;

  let query = supabase.from("organization_overview").select(listColumns, { count: "exact" });

  if (params.q) query = query.ilike("search_text", `%${escapeLike(params.q.toLowerCase())}%`);
  if (params.ansvarlig) query = query.eq("account_manager_id", params.ansvarlig);
  if (params.klasse) query = query.eq("customer_class", params.klasse as "A" | "B" | "C");
  if (params.status) query = query.eq("status", params.status as "prospect" | "active" | "inactive");
  if (params.marked) query = query.eq("market", params.marked);
  if (params.besoeg) query = query.in("visit_state", [...visitFilters[params.besoeg]]);

  const ascending = params.retning === "asc";
  query = query.order(sortColumns[params.sort], { ascending, nullsFirst: false });
  if (params.sort === "besoeg") query = query.order("next_visit_on", { ascending: true, nullsFirst: false });
  query = query.order("name", { ascending: true }).range(from, from + appConfig.pageSize - 1);

  const { data, count, error } = await query;
  if (error) throw new Error(`Kunne ikke hente kunder: ${error.message}`);
  return { rows: data ?? [], total: count ?? 0 };
}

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
