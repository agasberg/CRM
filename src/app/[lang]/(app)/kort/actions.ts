"use server";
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
