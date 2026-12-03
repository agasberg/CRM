"use server";
/**
 * Actions on the front page "I dag".
 * Every action re-checks the user's rights; the database checks them again (RLS).
 */
import { revalidatePath } from "next/cache";
import { requireWriter } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { frontPageTaskSchema } from "@/domain/tasks/schema";
import { flattenErrors, formDataToObject, type FieldErrors } from "@/domain/organizations/schema";
import { formatDate } from "@/lib/format";

export type ActionResult = { ok: boolean; message?: string; errors?: FieldErrors };

/** "Ny opgave" from the calendar: a reminder for a customer, or a private one for yourself. */
export async function createFrontPageTask(formData: FormData): Promise<ActionResult> {
  const user = await requireWriter();
  const parsed = frontPageTaskSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return { ok: false, errors: flattenErrors(parsed.error) };

  const supabase = await createClient();
  const { error } = await supabase.from("tasks").insert({ ...parsed.data, contact_id: null, owner_id: user.id });
  if (error) {
    if (error.code === "23503") return { ok: false, errors: { organization_id: "Kunden findes ikke" } };
    return { ok: false, message: error.code === "42501" ? "Du har ikke rettigheder til dette." : "Det lykkedes ikke. Prøv igen." };
  }
  revalidatePath("/i-dag");
  if (parsed.data.organization_id) revalidatePath(`/kunder/${parsed.data.organization_id}`);
  return { ok: true, message: `Opgaven er oprettet til ${formatDate(parsed.data.due_on)}.` };
}
