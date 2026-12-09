import "server-only";
import { createClient } from "@/lib/supabase/server";

export type Competitor = { id: string; name: string; is_active: boolean };

/** All competitors (active and inactive), by name. */
export async function listCompetitors(): Promise<Competitor[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("competitors").select("id, name, is_active").order("name").limit(1000);
  if (error) throw new Error(`Could not read competitors: ${error.message}`);
  return (data ?? []).sort((a, b) => a.name.localeCompare(b.name, "da"));
}

/** Competitors with how many customers use them, for Indstillinger. */
export async function listCompetitorUsage() {
  const supabase = await createClient();
  const { data, error } = await supabase.from("competitor_usage").select("id, name, is_active, customer_count").limit(1000);
  if (error) throw new Error(`Could not read competitors: ${error.message}`);
  return (data ?? [])
    .filter((c): c is { id: string; name: string; is_active: boolean; customer_count: number } => !!c.id && !!c.name)
    .sort((a, b) => a.name.localeCompare(b.name, "da"));
}
