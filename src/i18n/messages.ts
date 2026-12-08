/**
 * The dictionaries. Use them through:
 *  - Server Components: `const m = await getMessages()` (src/i18n/server.ts)
 *  - Client Components: `const m = useMessages()` (src/i18n/client.tsx)
 *  - Server Actions and route handlers: `const m = await getRequestMessages()`
 */
import type { Locale } from "./locales";
import { da } from "./da";
import { en } from "./en";

export type Messages = typeof da;

const all: Record<Locale, Messages> = { da, en };

export function messagesFor(locale: Locale): Messages {
  return all[locale];
}

/** Turn a label map into options for <Select>. */
export function toOptions<K extends string>(labels: Record<K, string>) {
  return (Object.entries(labels) as [K, string][]).map(([value, label]) => ({ value, label }));
}

/** Country name from an ISO code, or the code itself if unknown. */
export function countryName(m: Messages, code: string | null | undefined): string {
  if (!code) return "";
  return m.labels.country[code] ?? code;
}
