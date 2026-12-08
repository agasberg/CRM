"use server";
/**
 * Changing language. The choice is kept in a cookie (so pages show the right
 * language straight away) and on the user, so it follows them to other devices.
 */
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { isLocale, localeCookie, type Locale } from "./locales";
import { getRequestLocale } from "./server";

const cookieOptions = { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" as const };

/** The language picker (login page and "Min konto"). */
export async function setLanguage(locale: Locale): Promise<void> {
  if (!isLocale(locale)) return;
  (await cookies()).set(localeCookie, locale, cookieOptions);
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (data?.claims?.sub) await supabase.rpc("set_my_locale", { p_locale: locale });
}

/**
 * Right after login: use the language saved on the user. If none is saved yet,
 * save the one in use now (the browser's language or the login page choice).
 * Returns the language to show.
 */
export async function syncLanguageAfterLogin(): Promise<Locale> {
  const current = await getRequestLocale();
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const id = data?.claims?.sub;
  if (!id) return current;
  const { data: user } = await supabase.from("app_users").select("locale").eq("id", id).maybeSingle();
  if (!user) return current; // two-factor step not done yet: synced after it
  if (isLocale(user.locale)) {
    if (user.locale !== current) (await cookies()).set(localeCookie, user.locale, cookieOptions);
    return user.locale;
  }
  await supabase.rpc("set_my_locale", { p_locale: current });
  return current;
}
