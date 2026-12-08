import "server-only";
import { revalidatePath } from "next/cache";
import { locales } from "@/i18n/locales";

/**
 * Refresh a page after a change, by the address people see (/kunder, /i-dag).
 * The pages live under /da/… and /en/… (src/app/[lang]); the proxy hides that
 * from the address bar. revalidatePath needs the real path, so both languages
 * are refreshed here. Use this instead of revalidatePath.
 */
export function revalidatePage(path: string, type?: "page" | "layout") {
  for (const l of locales) revalidatePath(`/${l}${path === "/" ? "" : path}`, type);
}
