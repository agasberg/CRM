"use server";
/**
 * Saving and moving sales cases. The rules live in src/domain/sales/schema.ts
 * and are enforced again by the database.
 */
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireWriter } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { salesCaseSchema } from "@/domain/sales/schema";
import { flattenErrors, formDataToObject, type FieldErrors } from "@/domain/organizations/schema";
import { salesOutcomeLabel, salesStageLabel } from "@/i18n/da";

export type SalesResult = { ok: boolean; message?: string; errors?: FieldErrors };

const refresh = (orgId: string) => {
  revalidatePath("/pipeline");
  revalidatePath("/i-dag");
  revalidatePath("/kunder");
  revalidatePath(`/kunder/${orgId}`);
};

function dbError(error: { code?: string; message: string }): SalesResult {
  if (error.code === "42501") return { ok: false, message: "Du har ikke rettigheder til dette." };
  if (error.code === "23514") return { ok: false, message: "Salgssagen opfylder ikke reglerne for fasen. Tjek de påkrævede felter." };
  return { ok: false, message: "Salgssagen kunne ikke gemmes. Prøv igen." };
}

/** Create or edit a sales case (full form). */
export async function saveSalesCase(id: string | null, formData: FormData): Promise<SalesResult> {
  await requireWriter();
  const parsed = salesCaseSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return { ok: false, errors: flattenErrors(parsed.error), message: "Ret de markerede felter." };
  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("sales_cases").update(parsed.data).eq("id", z.uuid().parse(id))
    : await supabase.from("sales_cases").insert(parsed.data);
  if (error) return dbError(error);
  refresh(parsed.data.organization_id);
  return { ok: true, message: id ? "Salgssagen er gemt." : "Salgssagen er oprettet." };
}

/**
 * Move a case to another stage (drag and drop on the board, or "Flyt til").
 * Only the fields the new stage needs are sent; the rest is kept.
 */
export async function moveSalesCase(id: string, formData: FormData): Promise<SalesResult> {
  await requireWriter();
  const supabase = await createClient();
  const { data: current, error: readError } = await supabase
    .from("sales_cases")
    .select("title, organization_id, contact_id, owner_id, stage, outcome, outcome_reason, amount, currency, quote_date, expected_close_date, closed_on, final_amount, notes")
    .eq("id", z.uuid().parse(id))
    .maybeSingle();
  if (readError || !current) return { ok: false, message: "Salgssagen findes ikke." };

  const changes = formDataToObject(formData);
  const parsed = salesCaseSchema.safeParse({ ...current, ...changes });
  if (!parsed.success) return { ok: false, errors: flattenErrors(parsed.error), message: "Udfyld de påkrævede felter." };
  const { error } = await supabase.from("sales_cases").update(parsed.data).eq("id", id);
  if (error) return dbError(error);
  refresh(parsed.data.organization_id);
  const where = parsed.data.stage === "closed" && parsed.data.outcome
    ? `Afsluttet som ${salesOutcomeLabel[parsed.data.outcome].toLowerCase()}`
    : `Flyttet til ${salesStageLabel[parsed.data.stage]}`;
  return { ok: true, message: `${current.title}: ${where}.` };
}

export async function deleteSalesCase(id: string, organizationId: string): Promise<SalesResult> {
  await requireWriter();
  const supabase = await createClient();
  const { error } = await supabase.rpc("soft_delete_record", { p_table: "sales_cases", p_id: z.uuid().parse(id) });
  if (error) return { ok: false, message: error.code === "42501" ? "Du kan kun slette dine egne salgssager." : "Kunne ikke slette." };
  refresh(organizationId);
  return { ok: true, message: "Salgssagen er slettet." };
}
