"use server";
/**
 * Customer list actions: saved views ("Gemte visninger") and changing many customers at once.
 */
import { revalidatePath } from "next/cache";
import { getCurrentUser, requireWriter } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { applyListFilters } from "@/lib/data/organizations";
import { parseListParams, toQueryString } from "@/domain/organizations/list-params";
import { bulkEditSchema, bulkIdsSchema, bulkMax } from "@/domain/organizations/bulk-edit";

export type ActionState = { ok?: boolean; message?: string; error?: string };

/** Keeps only the list's own parameters, so a saved view cannot carry anything else. */
function cleanQuery(raw: string): string {
  const params = parseListParams(Object.fromEntries(new URLSearchParams(raw)));
  return toQueryString({ ...params, side: 1, vaelg: false }).replace(/^\?/, "");
}

export async function saveView(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await getCurrentUser();
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return { error: "Giv visningen et navn." };
  if (name.length > 60) return { error: "Navnet må højst være 60 tegn." };
  const supabase = await createClient();
  const { error } = await supabase.from("saved_views").insert({
    name,
    query: cleanQuery(String(formData.get("query") ?? "")),
    shared: formData.get("shared") === "on",
  });
  if (error?.code === "23505") return { error: "Du har allerede en visning med det navn." };
  if (error) return { error: "Kunne ikke gemme visningen. Prøv igen." };
  revalidatePath("/kunder");
  return { ok: true, message: `Visningen "${name}" er gemt.` };
}

export async function deleteView(id: string): Promise<void> {
  await getCurrentUser();
  const supabase = await createClient();
  await supabase.from("saved_views").delete().eq("id", id);
  revalidatePath("/kunder");
}

export async function bulkUpdateOrganizations(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireWriter();
  const changes = bulkEditSchema.safeParse({
    account_manager_id: String(formData.get("account_manager_id") ?? ""),
    customer_class: String(formData.get("customer_class") ?? ""),
    status: String(formData.get("status") ?? ""),
    market: String(formData.get("market") ?? ""),
  });
  if (!changes.success) return { error: changes.error.issues[0]?.message ?? "Ugyldige ændringer." };

  const supabase = await createClient();
  let ids: string[];
  if (formData.get("scope") === "all") {
    // Everything matching the list's current search and filters (re-read on the server).
    const params = parseListParams(Object.fromEntries(new URLSearchParams(String(formData.get("query") ?? ""))));
    const { data, error } = await applyListFilters(supabase.from("organization_overview").select("id"), params).limit(bulkMax + 1);
    if (error) return { error: "Kunne ikke finde kunderne. Prøv igen." };
    ids = (data ?? []).map((r: { id: string | null }) => r.id!).filter(Boolean);
    if (ids.length > bulkMax) return { error: `Filteret matcher mere end ${bulkMax} kunder. Afgræns det, og prøv igen.` };
  } else {
    ids = formData.getAll("ids").map(String);
  }
  const parsedIds = bulkIdsSchema.safeParse(ids);
  if (!parsedIds.success) return { error: parsedIds.error.issues[0]?.message ?? "Vælg mindst én kunde." };

  let updated = 0;
  // In chunks, so the request stays small. Each change is logged in the change log as usual.
  for (let i = 0; i < parsedIds.data.length; i += 200) {
    const chunk = parsedIds.data.slice(i, i + 200);
    const { data, error } = await supabase.from("organizations").update(changes.data).in("id", chunk).is("deleted_at", null).select("id");
    if (error) {
      return { error: `Stoppede efter ${updated} kunder: ${error.code === "42501" ? "du har ikke rettigheder." : "kunne ikke gemme."}` };
    }
    updated += data.length;
  }
  revalidatePath("/kunder");
  return { ok: true, message: `${updated} ${updated === 1 ? "kunde er" : "kunder er"} opdateret.` };
}
