"use server";
import { revalidatePage } from "@/lib/revalidate";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { flattenErrors, formDataToObject, type FieldErrors } from "@/domain/organizations/schema";
import { settingsSchema } from "@/domain/settings/schema";
import { getRequestMessages } from "@/i18n/server";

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
