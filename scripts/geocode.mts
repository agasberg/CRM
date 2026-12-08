/**
 * Places customers on the map: looks up the address of every customer that has
 * no map point yet (or whose address changed) and stores the point.
 * Runs every night (GitHub Actions "nightly.yml"); run it by hand after a big import:
 *
 *   npm run geocode               all customers that need it
 *   npm run geocode -- --max 50   at most 50
 *
 * The public address service allows one lookup per second, so 500 customers take about 10 minutes.
 */
import { parseArgs } from "node:util";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../src/lib/supabase/database.types.ts";
import { locatePending } from "../src/lib/geo/locate.ts";
import { env } from "./lib/backup-common.mts";

const { values } = parseArgs({ options: { max: { type: "string", default: "5000" } } });
const max = Math.max(1, Number.parseInt(values.max ?? "5000", 10) || 5000);

const supabase = createClient<Database>(env("NEXT_PUBLIC_SUPABASE_URL"), env("SUPABASE_SECRET_KEY"), { auth: { persistSession: false } });

let found = 0;
let notFound = 0;
let remaining = 0;
while (found + notFound < max) {
  const r = await locatePending(supabase, { limit: Math.min(50, max - found - notFound) });
  found += r.found;
  notFound += r.notFound;
  remaining = r.remaining;
  if (r.unavailable) {
    console.error("Adressesøgningen svarer ikke lige nu. Resten placeres ved næste kørsel.");
    break;
  }
  if (r.found + r.notFound === 0) break;
  console.log(`… ${found + notFound} slået op`);
}
console.log(`Kort: ${found} placeret, ${notFound} adresser ikke fundet, ${remaining} venter.`);
