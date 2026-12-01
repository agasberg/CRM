import "server-only";
import { createClient } from "@/lib/supabase/server";

const columns =
  "id, title, organization_id, contact_id, owner_id, stage, outcome, outcome_reason, amount, currency, quote_date, expected_close_date, closed_on, final_amount, notes, created_at, updated_at, organizations(name), contacts(full_name)";

export type SalesCaseRow = {
  id: string;
  title: string;
  organization_id: string;
  contact_id: string | null;
  owner_id: string;
  stage: "lead" | "opportunity" | "closed";
  outcome: "won" | "lost" | "cancelled" | null;
  outcome_reason: string | null;
  amount: number | null;
  currency: string;
  quote_date: string | null;
  expected_close_date: string | null;
  closed_on: string | null;
  final_amount: number | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  organizations: { name: string } | null;
  contacts: { full_name: string } | null;
};

export type PipelineFilter = {
  owner: string; // "" = everyone
  q: string; // customer or title contains
  closedSince: string; // ISO date: closed cases shown from this date
};

/** All open cases + cases closed since `closedSince`, for the pipeline. */
export async function listSalesCases(f: PipelineFilter): Promise<SalesCaseRow[]> {
  const supabase = await createClient();
  let query = supabase
    .from("sales_cases")
    .select(columns)
    .or(`stage.neq.closed,closed_on.gte.${f.closedSince}`)
    .order("expected_close_date", { ascending: true, nullsFirst: false })
    .order("updated_at", { ascending: false })
    .limit(2000);
  if (f.owner) query = query.eq("owner_id", f.owner);
  const { data, error } = await query;
  if (error) throw new Error(`Kunne ikke hente salgssager: ${error.message}`);
  const rows = (data ?? []) as unknown as SalesCaseRow[];
  const q = f.q.trim().toLowerCase();
  return q ? rows.filter((r) => r.title.toLowerCase().includes(q) || (r.organizations?.name ?? "").toLowerCase().includes(q)) : rows;
}

/** All cases for one customer (newest first). */
export async function getCustomerSalesCases(organizationId: string): Promise<SalesCaseRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sales_cases")
    .select(columns)
    .eq("organization_id", organizationId)
    .order("stage")
    .order("updated_at", { ascending: false });
  if (error) throw new Error(`Kunne ikke hente salgssager: ${error.message}`);
  return (data ?? []) as unknown as SalesCaseRow[];
}

/** Open opportunities for the front page: overdue close dates first. */
export async function getOpenOpportunities(ownerId: string | null): Promise<SalesCaseRow[]> {
  const supabase = await createClient();
  let query = supabase
    .from("sales_cases")
    .select(columns)
    .eq("stage", "opportunity")
    .order("expected_close_date", { ascending: true })
    .limit(200);
  if (ownerId) query = query.eq("owner_id", ownerId);
  const { data, error } = await query;
  if (error) throw new Error(`Kunne ikke hente salgsmuligheder: ${error.message}`);
  return (data ?? []) as unknown as SalesCaseRow[];
}
