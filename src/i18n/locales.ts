/**
 * The languages the CRM speaks. Plain module: usable in the proxy, on the
 * server and in the browser.
 *
 * To add a language: add its code here, make a folder next to da/ and en/
 * with the same files, and add it to messages.ts.
 */
export const locales = ["da", "en"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "da";

/** Cookie with the chosen language (set at login from the user's profile, or by the language picker). */
export const localeCookie = "crm_lang";

/** Locale used for dates and numbers. en-GB: 31/12/2026 and 1,250.50. */
export const intlLocale: Record<Locale, string> = { da: "da-DK", en: "en-GB" };

/** Shown in the language picker, each in its own language. */
export const localeName: Record<Locale, string> = { da: "Dansk", en: "English" };

export const isLocale = (v: unknown): v is Locale => typeof v === "string" && (locales as readonly string[]).includes(v);

/**
 * The browser's preferred language from the Accept-Language header:
 * the first of da/en in the user's order. Norwegian and Swedish read Danish
 * well, so they get Danish. Anything else gets English; no header gets Danish.
 */
export function negotiateLocale(acceptLanguage: string | null | undefined): Locale {
  if (!acceptLanguage) return defaultLocale;
  const prefs = acceptLanguage
    .split(",")
    .map((part, i) => {
      const [tag, ...params] = part.trim().toLowerCase().split(";");
      const q = Number(params.find((p) => p.trim().startsWith("q="))?.split("=")[1] ?? 1);
      return { lang: tag.split("-")[0], q: Number.isFinite(q) ? q : 0, i };
    })
    .filter((p) => p.lang && p.q > 0)
    .sort((a, b) => b.q - a.q || a.i - b.i);
  for (const p of prefs) {
    if (p.lang === "da" || p.lang === "nb" || p.lang === "no" || p.lang === "nn" || p.lang === "sv") return "da";
    if (p.lang === "en") return "en";
  }
  return prefs.length ? "en" : defaultLocale;
}
