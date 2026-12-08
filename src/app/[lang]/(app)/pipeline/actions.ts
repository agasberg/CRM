"use server";
/**
 * Saving and moving sales cases. The rules live in src/domain/sales/schema.ts
 * and are enforced again by the database.
 */
import { revalidatePage } from "@/lib/revalidate";
import { z } from "zod";
import { requireWriter } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { salesCaseSchema } from "@/domain/sales/schema";
import { flattenErrors, formDataToObject, withSchemaNumbers, type FieldErrors } from "@/domain/organizations/schema";
import { getRequestLocale, getRequestMessages } from "@/i18n/server";
import type { Messages } from "@/i18n/messages";

const amountFields = ["amount", "final_amount"];

export type SalesResult = { ok: boolean; message?: string; errors?: FieldErrors };

const refresh = (orgId: string) => {
  revalidatePage("/pipeline");
  revalidatePage("/i-dag");
  revalidatePage("/kunder");
  revalidatePage(`/kunder/${orgId}`);
};

function dbError(t: Messages["sales"]["actions"], error: { code?: string; message: string }): SalesResult {
  if (error.code === "42501") return { ok: false, message: t.denied };
  if (error.code === "23514") return { ok: false, message: t.rules };
  return { ok: false, message: t.failed };
}

/** Create or edit a sales case (full form). */
export async function saveSalesCase(id: string | null, formData: FormData): Promise<SalesResult> {
  await requireWriter();
  const [m, locale] = await Promise.all([getRequestMessages(), getRequestLocale()]);
  const t = m.sales.actions;
  const parsed = salesCaseSchema.safeParse(withSchemaNumbers(formDataToObject(formData), locale, amountFields));
  if (!parsed.success) return { ok: false, errors: flattenErrors(parsed.error, m), message: t.fixFields };
  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("sales_cases").update(parsed.data).eq("id", z.uuid().parse(id))
    : await supabase.from("sales_cases").insert(parsed.data);
  if (error) return dbError(t, error);
  refresh(parsed.data.organization_id);
  return { ok: true, message: id ? t.saved : t.created };
}

/**
 * Move a case to another stage (drag and drop on the board, or "Flyt til").
 * Only the fields the new stage needs are sent; the rest is kept.
 */
export async function moveSalesCase(id: string, formData: FormData): Promise<SalesResult> {
  await requireWriter();
  const [m, locale] = await Promise.all([getRequestMessages(), getRequestLocale()]);
  const t = m.sales.actions;
  const supabase = await createClient();
  const { data: current, error: readError } = await supabase
    .from("sales_cases")
    .select("title, organization_id, contact_id, owner_id, stage, outcome, outcome_reason, amount, currency, quote_date, expected_close_date, closed_on, final_amount, notes")
    .eq("id", z.uuid().parse(id))
    .maybeSingle();
  if (readError || !current) return { ok: false, message: t.missing };

  const changes = withSchemaNumbers(formDataToObject(formData), locale, amountFields);
  const parsed = salesCaseSchema.safeParse({ ...current, ...changes });
  if (!parsed.success) return { ok: false, errors: flattenErrors(parsed.error, m), message: t.fillRequired };
  const { error } = await supabase.from("sales_cases").update(parsed.data).eq("id", id);
  if (error) return dbError(t, error);
  refresh(parsed.data.organization_id);
  const where = parsed.data.stage === "closed" && parsed.data.outcome
    ? t.closedAs(m.labels.salesOutcome[parsed.data.outcome])
    : t.movedTo(m.labels.salesStage[parsed.data.stage]);
  return { ok: true, message: t.result(current.title, where) };
}

export async function deleteSalesCase(id: string, organizationId: string): Promise<SalesResult> {
  await requireWriter();
  const supabase = await createClient();
  const { error } = await supabase.rpc("soft_delete_record", { p_table: "sales_cases", p_id: z.uuid().parse(id) });
  const t = (await getRequestMessages()).sales.actions;
  if (error) return { ok: false, message: error.code === "42501" ? t.deleteOwnOnly : t.deleteFailed };
  refresh(organizationId);
  return { ok: true, message: t.deleted };
}
