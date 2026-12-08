/**
 * Finds map points for customers whose address has not been looked up yet
 * (location_state "pending" in the organization_map view) and stores them.
 *
 * Used by the web app (right after a customer is saved, and the "Find
 * placeringer" button on the map) and by `npm run geocode` / the nightly job.
 * Only relative imports, so the scripts can use it too.
 *
 * Settings (environment variables, all optional):
 *   GEOCODER_URL    Nominatim-compatible service. Default https://nominatim.openstreetmap.org
 *                   "off" turns lookups off (tests).
 *   GEOCODER_EMAIL  Contact address sent with each lookup, as the public service asks.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../supabase/database.types";
import { geocodeAttempts, parseNominatim, type AddressParts, type GeoPoint, type Precision } from "../../domain/geo/geocode";

type Client = SupabaseClient<Database>;

const DEFAULT_URL = "https://nominatim.openstreetmap.org";
/** The public Nominatim service allows one lookup per second. */
const MIN_GAP_MS = 1100;
let lastLookup = 0;

export class GeocoderUnavailable extends Error {}

function geocoderUrl(): string | null {
  const url = (process.env.GEOCODER_URL ?? "").trim();
  if (url.toLowerCase() === "off") return null;
  return (url || DEFAULT_URL).replace(/\/+$/, "");
}

export function geocodingEnabled(): boolean {
  return geocoderUrl() !== null;
}

async function waitTurn() {
  const wait = lastLookup + MIN_GAP_MS - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastLookup = Date.now();
}

/** One search. Returns the point, null when nothing was found, or throws GeocoderUnavailable. */
async function search(base: string, params: Record<string, string>): Promise<GeoPoint | null> {
  await waitTurn();
  const sp = new URLSearchParams({ ...params, format: "jsonv2", limit: "1", "accept-language": "da,en" });
  const email = (process.env.GEOCODER_EMAIL ?? "").trim();
  if (email) sp.set("email", email);
  let res: Response;
  try {
    res = await fetch(`${base}/search?${sp}`, {
      headers: { "User-Agent": `${process.env.NEXT_PUBLIC_APP_NAME || "CRM"} customer map` },
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
  } catch (e) {
    throw new GeocoderUnavailable(e instanceof Error ? e.message : String(e));
  }
  if (!res.ok) throw new GeocoderUnavailable(`HTTP ${res.status}`);
  return parseNominatim(await res.json());
}

/** Look up one address, most exact search first. */
export async function geocode(address: AddressParts): Promise<{ point: GeoPoint; precision: Precision } | null> {
  const base = geocoderUrl();
  if (!base) throw new GeocoderUnavailable("Geocoding is turned off (GEOCODER_URL=off)");
  for (const attempt of geocodeAttempts(address)) {
    const point = await search(base, attempt.params);
    if (point) return { point, precision: attempt.precision };
  }
  return null;
}

export type LocateResult = { found: number; notFound: number; remaining: number; unavailable: boolean };

/**
 * Look up customers that need a map point.
 * @param ids     only these customers (e.g. the one just saved); all when left out
 * @param limit   at most this many lookups (each takes about a second)
 */
export async function locatePending(supabase: Client, { ids, limit }: { ids?: string[]; limit: number }): Promise<LocateResult> {
  const result: LocateResult = { found: 0, notFound: 0, remaining: 0, unavailable: false };
  if (!geocodingEnabled()) return { ...result, unavailable: true };

  let query = supabase
    .from("organization_map")
    .select("id, street, postal_code, city, country, address_key", { count: "exact" })
    .eq("location_state", "pending")
    .order("name")
    .limit(limit);
  if (ids) query = query.in("id", ids);
  const { data, count, error } = await query;
  if (error) throw new Error(`Could not read customers to place on the map: ${error.message}`);

  const rows = data ?? [];
  result.remaining = count ?? rows.length;
  for (const row of rows) {
    if (!row.id || row.address_key === null) continue;
    let hit: Awaited<ReturnType<typeof geocode>>;
    try {
      hit = await geocode(row);
    } catch (e) {
      if (e instanceof GeocoderUnavailable) {
        // Try again later; nothing is stored, so the customer stays "pending".
        console.error(`Geocoding unavailable: ${e.message}`);
        result.unavailable = true;
        break;
      }
      throw e;
    }
    const { error: saveError } = await supabase.from("organization_locations").upsert({
      organization_id: row.id,
      address_key: row.address_key,
      status: hit ? "found" : "not_found",
      precision: hit?.precision ?? null,
      latitude: hit?.point.latitude ?? null,
      longitude: hit?.point.longitude ?? null,
      located_at: new Date().toISOString(),
    });
    if (saveError) throw new Error(`Could not save map point: ${saveError.message}`);
    if (hit) result.found++;
    else result.notFound++;
    result.remaining--;
  }
  return result;
}
