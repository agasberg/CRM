"use server";
import { z } from "zod";
import { TOUR_MAX } from "@/domain/geo/tour";
import { getRequestMessages } from "@/i18n/server";
import { requireWriter } from "@/lib/auth";
import { locatePending } from "@/lib/geo/locate";
import { revalidatePage } from "@/lib/revalidate";
import { createClient } from "@/lib/supabase/server";

/** How many customers one press of "Find placeringer nu" looks up (about a second each). */
const BATCH = 20;

export type LocateState = { found: number; notFound: number; remaining: number; unavailable: boolean } | null;

/** "Find placeringer nu" on the map: looks up the next customers that are not on the map yet. */
export async function locateNow(): Promise<LocateState> {
  await requireWriter();
  const supabase = await createClient();
  const result = await locatePending(supabase, { limit: BATCH });
  revalidatePage("/kort");
  return result;
}

export type PlanTourResult = { ok: true; planned: number; already: number } | { ok: false; error: string };

const planTourSchema = z.object({
  ids: z.array(z.uuid()).min(1).max(TOUR_MAX),
  date: z.iso.date(),
});

/**
 * Besøgstur (fase 16): plan a visit on the same day for every customer on the
 * tour. Customers that already have a visit planned that day are left alone.
 * The visits are the user's own (responsible = the user), as on the customer card.
 */
export async function planTourVisits(ids: string[], date: string): Promise<PlanTourResult> {
  await requireWriter();
  const t = (await getRequestMessages()).map.tour;
  const parsed = planTourSchema.safeParse({ ids: [...new Set(ids)], date });
  if (!parsed.success) return { ok: false, error: t.planInvalid };
  const supabase = await createClient();
  const { data: existing, error: readError } = await supabase
    .from("planned_visits")
    .select("organization_id")
    .in("organization_id", parsed.data.ids)
    .eq("planned_on", parsed.data.date)
    .eq("status", "planned")
    .is("deleted_at", null);
  if (readError) return { ok: false, error: t.planFailed };
  const already = new Set((existing ?? []).map((r) => r.organization_id));
  const rows = parsed.data.ids.filter((id) => !already.has(id)).map((id) => ({ organization_id: id, planned_on: parsed.data.date }));
  if (rows.length > 0) {
    const { error } = await supabase.from("planned_visits").insert(rows);
    if (error) return { ok: false, error: error.code === "42501" ? t.planDenied : t.planFailed };
  }
  revalidatePage("/i-dag");
  revalidatePage("/kort");
  revalidatePage("/kunder", "layout");
  return { ok: true, planned: rows.length, already: already.size };
}
