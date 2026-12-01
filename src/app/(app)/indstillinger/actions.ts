"use server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { flattenErrors, formDataToObject, type FieldErrors } from "@/domain/organizations/schema";
import { settingsSchema } from "@/domain/settings/schema";

export type SettingsState = { ok?: boolean; errors?: FieldErrors; message?: string };

export async function updateSettings(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  await requireAdmin();
  const parsed = settingsSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return { errors: flattenErrors(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase.from("settings").update(parsed.data).eq("id", 1);
  if (error) return { message: "Indstillingerne kunne ikke gemmes." };
  revalidatePath("/", "layout");
  return { ok: true, message: "Indstillingerne er gemt. Besøgsdatoer er beregnet på ny." };
}
