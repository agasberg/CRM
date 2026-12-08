import "server-only";
import { after } from "next/server";
import type { createClient } from "@/lib/supabase/server";
import { locatePending } from "./locate";

/**
 * After a customer is saved, find its map point once the page has been sent,
 * so saving is not slowed down. Does nothing when the address is unchanged.
 * If the lookup fails, the customer is placed later (map button or nightly job).
 */
export function locateAfterSave(supabase: Awaited<ReturnType<typeof createClient>>, organizationId: string) {
  after(async () => {
    try {
      await locatePending(supabase, { ids: [organizationId], limit: 1 });
    } catch (e) {
      console.error("Could not place customer on the map:", e instanceof Error ? e.message : e);
    }
  });
}
