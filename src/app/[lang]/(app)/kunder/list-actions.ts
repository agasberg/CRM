"use server";
/**
 * Customer list actions: saved views ("Gemte visninger") and changing many customers at once.
 */
import { revalidatePage } from "@/lib/revalidate";
import { getCurrentUser, requireWriter } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { applyListFilters } from "@/lib/data/organizations";
import { parseListParams, toQueryString } from "@/domain/organizations/list-params";
import { bulkEditSchema, bulkIdsSchema, bulkMax } from "@/domain/organizations/bulk-edit";
import { getRequestMessages } from "@/i18n/server";

export type ActionState = { ok?: boolean; message?: string; error?: string };

/** Keeps only the list's own parameters, so a saved view cannot carry anything else. */
function cleanQuery(raw: string): string {
  const params = parseListParams(Object.fromEntries(new URLSearchParams(raw)));
  return toQueryString({ ...params, side: 1, vaelg: false }).replace(/^\?/, "");
}

export async function saveView(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await getCurrentUser();
  const m = (await getRequestMessages()).customers.views;
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return { error: m.errors.nameMissing };
  if (name.length > 60) return { error: m.errors.nameTooLong };
  const supabase = await createClient();
  const { error } = await supabase.from("saved_views").insert({
    name,
    query: cleanQuery(String(formData.get("query") ?? "")),
    shared: formData.get("shared") === "on",
  });
  if (error?.code === "23505") return { error: m.errors.duplicate };
  if (error) return { error: m.errors.failed };
  revalidatePage("/kunder");
  return { ok: true, message: m.saved(name) };
}

export async function deleteView(id: string): Promise<void> {
  await getCurrentUser();
  const supabase = await createClient();
  await supabase.from("saved_views").delete().eq("id", id);
  revalidatePage("/kunder");
}

export async function bulkUpdateOrganizations(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireWriter();
  const m = (await getRequestMessages()).customers.bulk;
  const changes = bulkEditSchema(m.errors).safeParse({
    account_manager_id: String(formData.get("account_manager_id") ?? ""),
    customer_class: String(formData.get("customer_class") ?? ""),
    status: String(formData.get("status") ?? ""),
    market: String(formData.get("market") ?? ""),
    competitor: String(formData.get("competitor") ?? ""),
  });
  if (!changes.success) return { error: changes.error.issues[0]?.message ?? m.errors.invalid };

  const supabase = await createClient();
  let ids: string[];
  if (formData.get("scope") === "all") {
    // Everything matching the list's current search and filters (re-read on the server).
    const params = parseListParams(Object.fromEntries(new URLSearchParams(String(formData.get("query") ?? ""))));
    const { data, error } = await applyListFilters(supabase.from("organization_overview").select("id"), params).limit(bulkMax + 1);
    if (error) return { error: m.errors.notFound };
    ids = (data ?? []).map((r: { id: string | null }) => r.id!).filter(Boolean);
    if (ids.length > bulkMax) return { error: m.errors.tooMany(bulkMax) };
  } else {
    ids = formData.getAll("ids").map(String);
  }
  const parsedIds = bulkIdsSchema(m.errors).safeParse(ids);
  if (!parsedIds.success) return { error: parsedIds.error.issues[0]?.message ?? m.errors.pickCustomer };

  const { fields, competitor } = changes.data;
  let updated = 0;
  let competitorsChanged = 0;
  // In chunks, so the request stays small. Each change is logged in the change log as usual.
  for (let i = 0; i < parsedIds.data.length; i += 200) {
    const chunk = parsedIds.data.slice(i, i + 200);
    if (Object.keys(fields).length > 0) {
      const { data, error } = await supabase.from("organizations").update(fields).in("id", chunk).is("deleted_at", null).select("id");
      if (error) {
        return { error: m.errors.stopped(updated, error.code === "42501") };
      }
      updated += data.length;
    }
    if (competitor) {
      const { data, error } = await supabase.rpc("bulk_set_competitors", {
        p_ids: chunk,
        p_action: competitor.action,
        ...(competitor.competitor ? { p_competitor: competitor.competitor } : {}),
      });
      if (error) {
        return { error: m.errors.stopped(Math.max(updated, competitorsChanged), error.code === "42501") };
      }
      competitorsChanged += data ?? 0;
    }
  }
  // Customers that already had the competitor (or the answer) are left as they are.
  if (Object.keys(fields).length === 0) updated = competitorsChanged;
  revalidatePage("/kunder");
  return { ok: true, message: m.done(updated) };
}
