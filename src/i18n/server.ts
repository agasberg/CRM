/**
 * Language on the server.
 *
 * Pages and Server Components read the language from the URL segment that the
 * proxy adds (/kunder is served as /da/kunder or /en/kunder). Server Actions and
 * route handlers cannot read that, so they use the language cookie instead.
 */
import "server-only";
import { cookies, headers } from "next/headers";
import { lang } from "next/root-params";
import { formatters } from "@/lib/format";
import { isLocale, localeCookie, negotiateLocale, type Locale } from "./locales";
import { messagesFor } from "./messages";

/** Server Components: the language of the page being rendered. */
export async function getLocale(): Promise<Locale> {
  const l = await lang();
  return isLocale(l) ? l : "da";
}

export async function getMessages() {
  return messagesFor(await getLocale());
}

export async function getFormat() {
  return formatters(await getLocale());
}

/** Server Actions and route handlers: the language cookie, else the browser's language. */
export async function getRequestLocale(): Promise<Locale> {
  const c = (await cookies()).get(localeCookie)?.value;
  if (isLocale(c)) return c;
  return negotiateLocale((await headers()).get("accept-language"));
}

export async function getRequestMessages() {
  return messagesFor(await getRequestLocale());
}
