/**
 * Danish formatting for dates, numbers and money.
 * All "today" logic uses Danish time (Europe/Copenhagen).
 */
import { appConfig } from "@/config/app";

const dateFormatter = new Intl.DateTimeFormat("da-DK", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "UTC", // ISO dates (YYYY-MM-DD) are parsed as UTC midnight
});

const dateTimeFormatter = new Intl.DateTimeFormat("da-DK", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: appConfig.timeZone,
});

/** "2026-03-05" → "05.03.2026". Returns "" for empty values. */
export function formatDate(isoDate: string | null | undefined): string {
  if (!isoDate) return "";
  const d = new Date(isoDate.length === 10 ? `${isoDate}T00:00:00Z` : isoDate);
  if (Number.isNaN(d.getTime())) return "";
  if (isoDate.length !== 10) {
    // a timestamp: show the Danish calendar date
    return dateFormatter.format(new Date(`${toDanishIsoDate(d)}T00:00:00Z`));
  }
  return dateFormatter.format(d);
}

/** Timestamp → "05.03.2026 14.30" in Danish time. */
export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return dateTimeFormatter.format(d);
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

const numberFormatter = new Intl.NumberFormat("da-DK", { maximumFractionDigits: 2 });

/** 1234567.5 → "1.234.567,5" */
export function formatNumber(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === "") return "";
  const n = typeof value === "string" ? Number(value) : value;
  if (!Number.isFinite(n)) return "";
  return numberFormatter.format(n);
}

/** 1234567 → "1.234.567 kr." (DKK) or "1.234.567 EUR" for other currencies. */
export function formatMoney(value: number | string | null | undefined, currency = "DKK"): string {
  const formatted = formatNumber(value);
  if (!formatted) return "";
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
export function formatMoneyTotals(rows: { currency: string; amount: number | null }[]): string {
  const sums = sumByCurrency(rows);
  return sums.length === 0 ? "0 kr." : sums.map((x) => formatMoney(x.amount, x.currency)).join(" + ");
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

/** "2026-12-01" + 7 → "2026-12-08" (calendar days, no time zone involved). */
export function addDaysIso(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
