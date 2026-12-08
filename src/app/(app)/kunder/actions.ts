"use server";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getCurrentUser, requireWriter } from "@/lib/auth";
import { listColumnsCookie, normalizeColumns } from "@/domain/organizations/list-columns";
import { createClient } from "@/lib/supabase/server";
import {
  flattenErrors,
  formDataToObject,
  keyInfoSchema,
  organizationSchema,
  salesFiguresKey,
  type FieldErrors,
} from "@/domain/organizations/schema";

export type FormState = {
  errors?: FieldErrors;
  message?: string;
  values?: Record<string, string | string[]>;
};

/** Turns database errors into messages a user understands. */
function friendlyDbError(error: { code?: string; message: string }): FormState {
  if (error.code === "23505" && error.message.includes("organizations_registration_unique")) {
    return { errors: { registration_number: "Der findes allerede en kunde med dette CVR/reg.nr. i samme land." } };
  }
  if (error.code === "23505" && error.message.includes("organizations_bc_customer_no_key")) {
    return { errors: { bc_customer_no: "En anden kunde har allerede dette BC-kundenummer." } };
  }
  if (error.code === "23514" && /parent|moderselskab/.test(error.message)) {
    return { errors: { parent_organization_id: "Kunden kan ikke være moderselskab for sig selv, heller ikke via et datterselskab." } };
  }
  if (error.code === "42501") return { message: "Du har ikke rettigheder til at gemme." };
  return { message: "Kunne ikke gemme. Prøv igen, eller kontakt support." };
}

export async function createOrganization(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireWriter();
  const values = formDataToObject(formData);
  const parsed = organizationSchema.safeParse(values);
  if (!parsed.success) return { errors: flattenErrors(parsed.error), values };

  const hasSales = [parsed.data.sales_12m_amount, parsed.data.sales_24m_amount, parsed.data.sales_36m_amount, parsed.data.sales_12m_volume_m3].some((v) => v !== null);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("organizations")
    .insert({ ...parsed.data, sales_source: hasSales ? "manual" : null })
    .select("id")
    .single();
  if (error) return { ...friendlyDbError(error), values };

  revalidatePath("/kunder");
  redirect(`/kunder/${data.id}?gemt=1`);
}

export async function updateOrganization(id: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireWriter();
  const values = formDataToObject(formData);
  const parsed = organizationSchema.safeParse(values);
  if (!parsed.success) return { errors: flattenErrors(parsed.error), values };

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
  if (error) return { ...friendlyDbError(error), values };

  revalidatePath("/kunder");
  revalidatePath(`/kunder/${id}`);
  redirect(`/kunder/${id}?gemt=1`);
}

/** Quick edit of "Vigtig info og aftaler" directly on the card. */
export async function updateKeyInfo(id: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireWriter();
  const parsed = keyInfoSchema.safeParse(formData.get("key_info") ?? "");
  if (!parsed.success) return { errors: { key_info: parsed.error.issues[0]?.message } };

  const supabase = await createClient();
  const { error } = await supabase.from("organizations").update({ key_info: parsed.data }).eq("id", id);
  if (error) return friendlyDbError(error);
  revalidatePath(`/kunder/${id}`);
  return { message: "Gemt" };
}

export async function deleteOrganization(id: string): Promise<FormState> {
  await requireWriter();
  const supabase = await createClient();
  const { error } = await supabase.rpc("soft_delete_record", { p_table: "organizations", p_id: id });
  if (error) {
    return { message: error.code === "42501" ? "Du kan kun slette kunder, du selv er ansvarlig for." : "Kunne ikke slette kunden." };
  }
  revalidatePath("/kunder");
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
  revalidatePath("/kunder");
}
