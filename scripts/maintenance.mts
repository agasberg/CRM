/**
 * Nightly maintenance (runs after the backup):
 *  - permanently removes items that have been in the recycle bin longer than
 *    Indstillinger → "Papirkurven tømmes efter", incl. their files,
 *  - removes unfinished uploads older than a day,
 *  - deletes change-log entries older than Indstillinger → "Ændringslog gemmes i".
 *
 *   npm run maintenance
 */
import { createClient } from "@supabase/supabase-js";
import { BUCKET, env } from "./lib/backup-common.mts";

const supabase = createClient(env("NEXT_PUBLIC_SUPABASE_URL"), env("SUPABASE_SECRET_KEY"), { auth: { persistSession: false } });
const { data, error } = await supabase.rpc("run_maintenance");
if (error) {
  console.error(`Oprydning fejlede: ${error.message}`);
  process.exit(1);
}
const result = data as { removed: Record<string, number>; storage_paths: string[] };
for (let i = 0; i < result.storage_paths.length; i += 100) {
  const { error: rmError } = await supabase.storage.from(BUCKET).remove(result.storage_paths.slice(i, i + 100));
  if (rmError) console.error(`Kunne ikke slette filer: ${rmError.message}`);
}
console.log("Oprydning færdig:", JSON.stringify(result.removed), `${result.storage_paths.length} filer slettet.`);
