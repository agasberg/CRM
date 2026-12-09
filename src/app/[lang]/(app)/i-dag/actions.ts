"use server";
/**
 * Actions on the front page "I dag".
 * Every action re-checks the user's rights; the database checks them again (RLS).
 */
import { z } from "zod";
import { revalidatePage } from "@/lib/revalidate";
import { requireWriter } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { frontPageTaskSchema } from "@/domain/tasks/schema";
import { flattenErrors, formDataToObject, type FieldErrors } from "@/domain/organizations/schema";
import { formatDate } from "@/lib/format";
import { getRequestLocale } from "@/i18n/server";
import { messagesFor } from "@/i18n/messages";

export type ActionResult = { ok: boolean; message?: string; errors?: FieldErrors };

/** "Ny opgave" from the calendar: a reminder for a customer, or a private one for yourself. */
export async function createFrontPageTask(formData: FormData): Promise<ActionResult> {
  const user = await requireWriter();
  const locale = await getRequestLocale();
  const m = messagesFor(locale);
  const parsed = frontPageTaskSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return { ok: false, errors: flattenErrors(parsed.error, m) };

  const supabase = await createClient();
  const { error } = await supabase.from("tasks").insert({ ...parsed.data, contact_id: null, owner_id: user.id });
  if (error) {
    if (error.code === "23503") return { ok: false, errors: { organization_id: m.today.newTask.customerMissing } };
    return { ok: false, message: error.code === "42501" ? m.card.actions.denied : m.card.actions.failed };
  }
  revalidatePage("/i-dag");
  if (parsed.data.organization_id) revalidatePage(`/kunder/${parsed.data.organization_id}`);
  return { ok: true, message: m.today.newTask.createdFor(formatDate(parsed.data.due_on, locale)) };
}

/**
 * "Log interaktion" on the front page: what the log dialog needs for the chosen
 * customer (its contact persons and the next planned visit). Read only.
 */
export async function getLogContext(orgId: string): Promise<
  | { ok: true; name: string; contacts: { id: string; full_name: string; title: string | null; has_left: boolean; email: string | null }[]; plannedVisits: { id: string; planned_on: string }[] }
  | { ok: false; message: string }
> {
  await requireWriter();
  const m = messagesFor(await getRequestLocale());
  const id = z.uuid().safeParse(orgId);
  if (!id.success) return { ok: false, message: m.today.logInteraction.failed };
  const supabase = await createClient();
  const [org, contacts, visits] = await Promise.all([
    supabase.from("organizations").select("name").eq("id", id.data).is("deleted_at", null).maybeSingle(),
    supabase.from("contacts").select("id, full_name, title, has_left, email").eq("organization_id", id.data).is("anonymized_at", null)
      .order("has_left").order("is_primary", { ascending: false }).order("full_name"),
    supabase.from("planned_visits").select("id, planned_on").eq("organization_id", id.data).eq("status", "planned").order("planned_on"),
  ]);
  if (org.error || contacts.error || visits.error || !org.data) return { ok: false, message: m.today.logInteraction.failed };
  return { ok: true, name: org.data.name, contacts: contacts.data ?? [], plannedVisits: visits.data ?? [] };
}
