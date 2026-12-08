import "server-only";
import { mapConfig } from "@/config/map";
import { createClient } from "@/lib/supabase/server";
import { applyListFilters } from "@/lib/data/organizations";
import type { ListParams } from "@/domain/organizations/list-params";
import type { Database } from "@/lib/supabase/database.types";

const mapColumns =
  "id, name, street, postal_code, city, country, customer_class, status, account_manager_name, visit_state, next_visit_on, location_state, latitude, longitude, location_precision";

export type MapRow = Pick<
  Database["public"]["Views"]["organization_map"]["Row"],
  | "id" | "name" | "street" | "postal_code" | "city" | "country" | "customer_class" | "status" | "account_manager_name"
  | "visit_state" | "next_visit_on" | "location_state" | "latitude" | "longitude" | "location_precision"
>;

/** Customers matching the list's search and filters, with their map point (in pages of 1000). */
export async function listMapCustomers(params: ListParams): Promise<MapRow[]> {
  const supabase = await createClient();
  const out: MapRow[] = [];
  const pageSize = 1000;
  for (let from = 0; from < mapConfig.maxCustomers; from += pageSize) {
    let query = supabase.from("organization_map").select(mapColumns);
    query = applyListFilters(query, { ...params, sort: "navn", retning: "asc" }).order("id").range(from, from + pageSize - 1);
    const { data, error } = await query;
    if (error) throw new Error(`Could not read customers for the map: ${error.message}`);
    const rows = (data ?? []) as unknown as MapRow[];
    out.push(...rows);
    if (rows.length < pageSize) break;
  }
  return out;
}

/** The map state of one customer, for the customer card. */
export async function getCustomerLocation(id: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("organization_map")
    .select("location_state, location_precision")
    .eq("id", id)
    .maybeSingle();
  return data;
}
