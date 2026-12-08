"use client";
/**
 * Language in Client Components. The root layout wraps the app in
 * <LocaleProvider locale=...>; components then call useMessages() / useFormat().
 * Both dictionaries are small, so the browser has both and picks one.
 */
import { createContext, useContext, useMemo, type ReactNode } from "react";
import { formatters } from "@/lib/format";
import type { Locale } from "./locales";
import { messagesFor } from "./messages";

const LocaleContext = createContext<Locale>("da");

export function LocaleProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  return <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>;
}

export const useLocale = () => useContext(LocaleContext);
export const useMessages = () => messagesFor(useLocale());
export function useFormat() {
  const locale = useLocale();
  return useMemo(() => formatters(locale), [locale]);
}
