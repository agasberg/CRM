/**
 * Formatting for dates, numbers and money in Danish or English.
 * All "today" logic uses Danish time (Europe/Copenhagen).
 */
import { appConfig } from "@/config/app";

import { intlLocale, type Locale } from "@/i18n/locales";

// Formatters are expensive to create, so they are made once per language.
const cache = new Map<string, Intl.DateTimeFormat | Intl.NumberFormat>();
function dateFmt(locale: Locale, withTime: boolean): Intl.DateTimeFormat {
  const key = `d${withTime ? "t" : ""}-${locale}`;
  let f = cache.get(key) as Intl.DateTimeFormat | undefined;
  if (!f) {
    f = new Intl.DateTimeFormat(intlLocale[locale], withTime
      ? { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: appConfig.timeZone }
      : { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" }); // ISO dates (YYYY-MM-DD) are parsed as UTC midnight
    cache.set(key, f);
  }
  return f;
}
function numberFmt(locale: Locale): Intl.NumberFormat {
  const key = `n-${locale}`;
  let f = cache.get(key) as Intl.NumberFormat | undefined;
  if (!f) { f = new Intl.NumberFormat(intlLocale[locale], { maximumFractionDigits: 2 }); cache.set(key, f); }
  return f;
}

/** "2026-03-05" → "05.03.2026" (da) or "05/03/2026" (en). Returns "" for empty values. */
export function formatDate(isoDate: string | null | undefined, locale: Locale = "da"): string {
  if (!isoDate) return "";
  const d = new Date(isoDate.length === 10 ? `${isoDate}T00:00:00Z` : isoDate);
  if (Number.isNaN(d.getTime())) return "";
  if (isoDate.length !== 10) {
    // a timestamp: show the Danish calendar date
    return dateFmt(locale, false).format(new Date(`${toDanishIsoDate(d)}T00:00:00Z`));
  }
  return dateFmt(locale, false).format(d);
}

/** Timestamp → "05.03.2026 14.30" (da) or "05/03/2026, 14:30" (en), in Danish time. */
export function formatDateTime(iso: string | null | undefined, locale: Locale = "da"): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return dateFmt(locale, true).format(d);
}

/** The Danish calendar date of a moment as "YYYY-MM-DD". */
export function toDanishIsoDate(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: appConfig.timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
  return parts; // en-CA formats as YYYY-MM-DD
}

/** 1234567.5 → "1.234.567,5" (da) or "1,234,567.5" (en) */
export function formatNumber(value: number | string | null | undefined, locale: Locale = "da"): string {
  if (value === null || value === undefined || value === "") return "";
  const n = typeof value === "string" ? Number(value) : value;
  if (!Number.isFinite(n)) return "";
  return numberFmt(locale).format(n);
}

/** da: "1.234.567 kr." / "1.234.567 EUR". en: "DKK 1,234,567" / "EUR 1,234,567". */
export function formatMoney(value: number | string | null | undefined, currency = "DKK", locale: Locale = "da"): string {
  const formatted = formatNumber(value, locale);
  if (!formatted) return "";
  if (locale === "en") return `${currency} ${formatted}`;
  return currency === "DKK" ? `${formatted} kr.` : `${formatted} ${currency}`;
}

/** Sum amounts per currency (never converted). DKK first. */
export function sumByCurrency(rows: { currency: string; amount: number | null }[]): { currency: string; amount: number }[] {
  const map = new Map<string, number>();
  for (const r of rows) if (r.amount !== null) map.set(r.currency, (map.get(r.currency) ?? 0) + r.amount);
  return [...map.entries()]
    .map(([currency, amount]) => ({ currency, amount }))
    .sort((a, b) => (a.currency === "DKK" ? -1 : b.currency === "DKK" ? 1 : a.currency.localeCompare(b.currency)));
}

/** "250.000 kr. + 12.000 EUR"; "0 kr." when empty. */
export function formatMoneyTotals(rows: { currency: string; amount: number | null }[], locale: Locale = "da"): string {
  const sums = sumByCurrency(rows);
  return sums.length === 0 ? formatMoney(0, "DKK", locale) : sums.map((x) => formatMoney(x.amount, x.currency, locale)).join(" + ");
}

/**
 * Parse a Danish-typed number: "1.234.567,50" or "1234567.5" or "1 234 567".
 * Returns null for empty input and NaN for invalid input.
 */
export function parseDanishNumber(input: string | null | undefined): number | null {
  if (input === null || input === undefined) return null;
  let s = String(input).trim().replace(/\s|kr\.?|dkk/gi, "");
  if (s === "") return null;
  if (s.includes(",")) {
    // Danish style: dots are thousand separators, comma is decimal
    s = s.replace(/\./g, "").replace(",", ".");
  } else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) {
    // "1.234.567" = thousands separators only
    s = s.replace(/\./g, "");
  }
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : Number.NaN;
}

/**
 * Parse a number typed in the user's language. English: "1,234,567.50" (commas
 * are thousand separators). Danish: see parseDanishNumber.
 */
export function parseNumber(input: string | null | undefined, locale: Locale = "da"): number | null {
  if (locale === "da") return parseDanishNumber(input);
  if (input === null || input === undefined) return null;
  const s = String(input).trim().replace(/\s|kr\.?|dkk/gi, "").replace(/,/g, "");
  if (s === "") return null;
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : Number.NaN;
}

/**
 * The schemas read numbers the Danish way. An English user types "1,250.50";
 * this turns it into "1250,50" so the same schema can read it. Text that is
 * not a number is left as it is, so validation still reports it.
 */
export function toSchemaNumber(input: string, locale: Locale): string {
  if (locale === "da") return input;
  const n = parseNumber(input, locale);
  return n === null || Number.isNaN(n) ? input : String(n).replace(".", ",");
}

/** Bound formatters for one language, e.g. `const f = formatters("en"); f.date(x)`. */
export function formatters(locale: Locale) {
  return {
    locale,
    date: (v: string | null | undefined) => formatDate(v, locale),
    dateTime: (v: string | null | undefined) => formatDateTime(v, locale),
    number: (v: number | string | null | undefined) => formatNumber(v, locale),
    money: (v: number | string | null | undefined, currency = "DKK") => formatMoney(v, currency, locale),
    moneyTotals: (rows: { currency: string; amount: number | null }[]) => formatMoneyTotals(rows, locale),
    parseNumber: (v: string | null | undefined) => parseNumber(v, locale),
  };
}
export type Formatters = ReturnType<typeof formatters>;

/** "2026-12-01" + 7 → "2026-12-08" (calendar days, no time zone involved). */
export function addDaysIso(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
