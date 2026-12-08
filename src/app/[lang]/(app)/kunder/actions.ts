"use server";
import { revalidatePage } from "@/lib/revalidate";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getCurrentUser, requireWriter } from "@/lib/auth";
import { listColumnsCookie, normalizeColumns } from "@/domain/organizations/list-columns";
import { createClient } from "@/lib/supabase/server";
import { locateAfterSave } from "@/lib/geo/after-save";
import {
  flattenErrors,
  formDataToObject,
  keyInfoSchema,
  organizationNumberFields,
  withSchemaNumbers,
  organizationSchema,
  salesFiguresKey,
  type FieldErrors,
} from "@/domain/organizations/schema";
import { getRequestLocale, getRequestMessages } from "@/i18n/server";
import { issueText } from "@/domain/validation";
import type { Messages } from "@/i18n/messages";

export type FormState = {
  ok?: boolean;
  errors?: FieldErrors;
  message?: string;
  values?: Record<string, string | string[]>;
};

/** Turns database errors into messages a user understands. */
function friendlyDbError(m: Messages, error: { code?: string; message: string }): FormState {
  const t = m.card.save;
  if (error.code === "23505" && error.message.includes("organizations_registration_unique")) {
    return { errors: { registration_number: t.registrationTaken } };
  }
  if (error.code === "23505" && error.message.includes("organizations_bc_customer_no_key")) {
    return { errors: { bc_customer_no: t.bcTaken } };
  }
  if (error.code === "23514" && /parent|moderselskab/.test(error.message)) {
    return { errors: { parent_organization_id: t.parentLoop } };
  }
  if (error.code === "42501") return { message: t.denied };
  return { message: t.failed };
}

export async function createOrganization(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireWriter();
  const m = await getRequestMessages();
  const values = formDataToObject(formData);
  const parsed = organizationSchema.safeParse(withSchemaNumbers(values, await getRequestLocale(), organizationNumberFields));
  if (!parsed.success) return { errors: flattenErrors(parsed.error, m), values };

  const hasSales = [parsed.data.sales_12m_amount, parsed.data.sales_24m_amount, parsed.data.sales_36m_amount, parsed.data.sales_12m_volume_m3].some((v) => v !== null);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("organizations")
    .insert({ ...parsed.data, sales_source: hasSales ? "manual" : null })
    .select("id")
    .single();
  if (error) return { ...friendlyDbError(m, error), values };

  locateAfterSave(supabase, data.id);
  revalidatePage("/kunder");
  redirect(`/kunder/${data.id}?gemt=1`);
}

export async function updateOrganization(id: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireWriter();
  const m = await getRequestMessages();
  const values = formDataToObject(formData);
  const parsed = organizationSchema.safeParse(withSchemaNumbers(values, await getRequestLocale(), organizationNumberFields));
  if (!parsed.success) return { errors: flattenErrors(parsed.error, m), values };

  const supabase = await createClient();
  // Sales figures typed by hand are marked "manual"; unchanged figures keep their source (import/ERP).
  const { data: current } = await supabase
    .from("organizations")
    .select("sales_12m_amount, sales_24m_amount, sales_36m_amount, sales_12m_volume_m3, sales_currency, sales_as_of, sales_source")
    .eq("id", id)
    .maybeSingle();
  const salesChanged = !current || salesFiguresKey(current) !== salesFiguresKey(parsed.data);
  const hasSales = [parsed.data.sales_12m_amount, parsed.data.sales_24m_amount, parsed.data.sales_36m_amount, parsed.data.sales_12m_volume_m3].some((v) => v !== null);
  const { error } = await supabase
    .from("organizations")
    .update({ ...parsed.data, sales_source: !hasSales ? null : salesChanged ? "manual" : current?.sales_source })
    .eq("id", id);
  if (error) return { ...friendlyDbError(m, error), values };

  locateAfterSave(supabase, id);
  revalidatePage("/kunder");
  revalidatePage(`/kunder/${id}`);
  redirect(`/kunder/${id}?gemt=1`);
}

/** Quick edit of "Vigtig info og aftaler" directly on the card. */
export async function updateKeyInfo(id: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireWriter();
  const m = await getRequestMessages();
  const parsed = keyInfoSchema.safeParse(formData.get("key_info") ?? "");
  if (!parsed.success) return { errors: { key_info: issueText(m, parsed.error.issues[0]?.message ?? "") } };

  const supabase = await createClient();
  const { error } = await supabase.from("organizations").update({ key_info: parsed.data }).eq("id", id);
  if (error) return friendlyDbError(m, error);
  revalidatePage(`/kunder/${id}`);
  return { ok: true, message: m.card.save.saved };
}

export async function deleteOrganization(id: string): Promise<FormState> {
  await requireWriter();
  const supabase = await createClient();
  const { error } = await supabase.rpc("soft_delete_record", { p_table: "organizations", p_id: id });
  if (error) {
    const t = (await getRequestMessages()).card.save;
    return { message: error.code === "42501" ? t.deleteOwnOnly : t.deleteFailed };
  }
  revalidatePage("/kunder");
  redirect("/kunder?slettet=1");
}

/** Remembers which optional columns the user wants in the customer list (per browser, one year). */
export async function setListColumns(columns: string[]): Promise<void> {
  await getCurrentUser();
  const value = normalizeColumns(Array.isArray(columns) ? columns : []).join(",");
  (await cookies()).set(listColumnsCookie, value, {
    path: "/kunder",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
  });
  revalidatePage("/kunder");
}
