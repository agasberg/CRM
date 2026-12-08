"use server";
/**
 * Actions on the front page "I dag".
 * Every action re-checks the user's rights; the database checks them again (RLS).
 */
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
