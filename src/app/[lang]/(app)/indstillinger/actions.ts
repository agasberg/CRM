"use server";
import { revalidatePage } from "@/lib/revalidate";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { flattenErrors, formDataToObject, type FieldErrors } from "@/domain/organizations/schema";
import { settingsSchema } from "@/domain/settings/schema";
import { getRequestMessages } from "@/i18n/server";
import type { Messages } from "@/i18n/messages";

export type SettingsState = { ok?: boolean; errors?: FieldErrors; message?: string };

export async function updateSettings(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  await requireAdmin();
  const m = await getRequestMessages();
  const parsed = settingsSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return { errors: flattenErrors(parsed.error, m) };
  const supabase = await createClient();
  const { error } = await supabase.from("settings").update(parsed.data).eq("id", 1);
  if (error) return { message: m.settings.saveFailed };
  revalidatePage("/", "layout");
  return { ok: true, message: m.settings.saved };
}

/* ---------- Konkurrenter (fase 14) ---------- */

export type CompetitorResult = { ok?: boolean; message?: string; error?: string };

function competitorName(m: Messages, raw: FormDataEntryValue | null): { name: string } | { error: string } {
  const name = String(raw ?? "").replace(/\s+/g, " ").trim();
  if (!name) return { error: m.competitors.settings.nameRequired };
  if (name.length > 100) return { error: m.competitors.settings.nameTooLong };
  return { name };
}

function competitorDbError(m: Messages, error: { code?: string }): CompetitorResult {
  const t = m.competitors.settings;
  if (error.code === "23505") return { error: t.nameTaken };
  if (error.code === "23503") return { error: t.inUse };
  return { error: t.failed };
}

function refreshCompetitorPages() {
  revalidatePage("/indstillinger");
  revalidatePage("/kunder", "layout");
  revalidatePage("/kort");
}

export async function addCompetitor(_prev: CompetitorResult, formData: FormData): Promise<CompetitorResult> {
  await requireAdmin();
  const m = await getRequestMessages();
  const parsed = competitorName(m, formData.get("name"));
  if ("error" in parsed) return parsed;
  const supabase = await createClient();
  const { error } = await supabase.from("competitors").insert({ name: parsed.name });
  if (error) return competitorDbError(m, error);
  refreshCompetitorPages();
  return { ok: true, message: m.competitors.settings.added(parsed.name) };
}

export async function renameCompetitor(id: string, _prev: CompetitorResult, formData: FormData): Promise<CompetitorResult> {
  await requireAdmin();
  const m = await getRequestMessages();
  const parsed = competitorName(m, formData.get("name"));
  if ("error" in parsed) return parsed;
  const supabase = await createClient();
  const { error } = await supabase.from("competitors").update({ name: parsed.name }).eq("id", id);
  if (error) return competitorDbError(m, error);
  refreshCompetitorPages();
  return { ok: true, message: m.competitors.settings.saved };
}

export async function setCompetitorActive(id: string, isActive: boolean): Promise<CompetitorResult> {
  await requireAdmin();
  const m = await getRequestMessages();
  const supabase = await createClient();
  const { error } = await supabase.from("competitors").update({ is_active: isActive }).eq("id", id);
  if (error) return competitorDbError(m, error);
  refreshCompetitorPages();
  return { ok: true };
}

export async function deleteCompetitor(id: string): Promise<{ message?: string } | void> {
  await requireAdmin();
  const m = await getRequestMessages();
  const supabase = await createClient();
  const { error } = await supabase.from("competitors").delete().eq("id", id);
  if (error) return { message: competitorDbError(m, error).error };
  refreshCompetitorPages();
}
