"use server";
import { revalidatePage } from "@/lib/revalidate";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getRequestMessages } from "@/i18n/server";

const tables = ["organizations", "contacts", "interactions", "documents", "sales_cases", "tasks", "planned_visits"] as const;

export async function restoreItem(table: string, id: string): Promise<{ ok: boolean; message: string }> {
  await requireAdmin();
  const t = z.enum(tables).parse(table);
  const m = (await getRequestMessages()).audit.trash;
  const supabase = await createClient();
  const { error } = await supabase.rpc("restore_record", { p_table: t, p_id: z.uuid().parse(id) });
  if (error) return { ok: false, message: m.restoreFailed };
  revalidatePage("/", "layout");
  return { ok: true, message: m.restored };
}
