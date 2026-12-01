import "server-only";
import { createClient } from "@/lib/supabase/server";

/** Earlier imports, newest first. */
export async function listImports() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("import_batches")
    .select("id, file_name, sheet_names, status, row_count, created_count, skipped_count, error_report, created_at, created_by, rolled_back_at")
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw new Error(`Kunne ikke hente importer: ${error.message}`);
  return data ?? [];
}

export type ImportBatch = Awaited<ReturnType<typeof listImports>>[number];
