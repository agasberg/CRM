/**
 * Import: turning spreadsheet cell values into CRM values.
 * Every parser returns `null` for an empty cell and `undefined` when the
 * value is present but cannot be understood (the row then gets a warning).
 */
import type { Currency, WoodSpecies } from "@/domain/organizations/schema";
import type { Enums } from "@/lib/supabase/database.types";

export type Cell = string | number | boolean | Date | null | undefined;

/** Plain trimmed text of a cell ("" for empty). */
export function cellText(v: Cell): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v).replace(/\s+/g, " ").trim();
}

const fold = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9æøå]+/g, " ").trim();

// ---------------------------------------------------------------------------
// Country
// ---------------------------------------------------------------------------
const countryNames: Record<string, string[]> = {
  DK: ["dk", "danmark", "denmark", "danemark", "dänemark", "dnk"],
  SE: ["se", "sverige", "sweden", "schweden", "zweden", "swe"],
  NO: ["no", "norge", "norway", "norwegen", "noorwegen", "nor"],
  DE: ["de", "tyskland", "germany", "deutschland", "duitsland", "allemagne", "deu"],
  FI: ["fi", "finland", "suomi", "finnland", "fin"],
  NL: ["nl", "holland", "nederland", "netherlands", "the netherlands", "niederlande", "pays bas", "nld"],
  BE: ["be", "belgien", "belgium", "belgie", "belgië", "belgique", "bel"],
  LU: ["lu", "luxembourg", "luxemburg", "letzebuerg", "lux"],
  PL: ["pl", "polen", "poland", "polska", "pol"],
  GB: ["gb", "uk", "storbritannien", "england", "united kingdom", "great britain", "gbr"],
  IS: ["is", "island", "iceland"],
  FO: ["fo", "færøerne", "faroe islands"],
  GL: ["gl", "grønland", "greenland"],
};

export function parseCountry(v: Cell): string | null | undefined {
  const t = fold(cellText(v));
  if (!t) return null;
  for (const [code, names] of Object.entries(countryNames)) {
    if (names.some((n) => fold(n) === t)) return code;
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// Customer class, status, industry, lead source, wood species
// ---------------------------------------------------------------------------
export function parseClass(v: Cell): "A" | "B" | "C" | null | undefined {
  const t = cellText(v).toUpperCase().replace(/[^A-Z]/g, " ").trim();
  if (!t) return null;
  // "A", "A-kunde", "Class B", "C customer"
  const m = t.match(/(?:^|\s)([ABC])(?:\s|$)/) ?? t.match(/^([ABC])/);
  return m ? (m[1] as "A" | "B" | "C") : undefined;
}

export function parseStatus(v: Cell): "prospect" | "active" | "inactive" | null | undefined {
  const t = fold(cellText(v));
  if (!t) return null;
  if (/^(aktiv|active|kunde|customer|ja|yes)$/.test(t)) return "active";
  if (/^(potentiel|prospect|potential|ny|new|lead|emne)$/.test(t)) return "prospect";
  if (/^(inaktiv|inactive|ophørt|stopped|tidligere|former|nej|no)$/.test(t)) return "inactive";
  return undefined;
}

type Industry = Enums<"industry">;

/** Words that point to an industry. Checked from the top; wine boxes before coffins ("Weinkiste"). */
const industryWords: [Industry, RegExp][] = [
  ["wine_boxes", /(vinkass|vinkiste|vinlåd|wine ?box|wine ?case|weinkiste|wijnkist|caisse(s)? (à|a) vin)/],
  ["coffins", /(kiste|coffin|casket|sarg|doodskist|cercueil)/],
  ["cheese_boards", /(ostepl|osteh|cheese|käse|kaese|kaas|fromage)/],
  ["window", /(vindue|window|fenster|venster|raam|fenetre|kozijn|glas)/],
  ["stairs", /(trap|stair|treppe|escalier|trapp)/],
  ["furniture", /(møbel|mobel|furniture|möbel|meubel|meuble|interior|kitchen|køkken|keuken)/],
  ["diy", /(diy|byggemarked|bauhaus|baumarkt|bouwmarkt|hardware|home improvement|gør det selv|retail|detail)/],
];

export function parseIndustry(v: Cell): Industry | null {
  const t = cellText(v).toLowerCase();
  if (!t) return null;
  for (const [code, re] of industryWords) if (re.test(t)) return code;
  return "other";
}

export function parseLeadSource(v: Cell): "trade_fair" | "inbound" | "outbound" | "referral" | "other" | null {
  const t = fold(cellText(v));
  if (!t) return null;
  if (/(messe|fair|beurs|show)/.test(t)) return "trade_fair";
  if (/(henvendelse|inbound|indgående)/.test(t)) return "inbound";
  if (/(opsøgning|outbound|cold|kold)/.test(t)) return "outbound";
  if (/(anbefal|referral|referred)/.test(t)) return "referral";
  return "other";
}

/**
 * "Fyr og gran", "pine/spruce", "Redwood, whitewood" → ["pine", "spruce"].
 * Redwood = Scots pine and whitewood = Norway spruce in the timber trade.
 * Other species are ignored (returned in `unknown` for a warning).
 */
export function parseWoodSpecies(v: Cell): { species: WoodSpecies[]; unknown: string[] } {
  const t = cellText(v).toLowerCase();
  if (!t) return { species: [], unknown: [] };
  const species = new Set<WoodSpecies>();
  const unknown: string[] = [];
  for (const part of t.split(/[,;/+&\n]|\bog\b|\band\b|\ben\b|\bund\b/)) {
    const p = part.trim();
    if (!p) continue;
    if (/(fyr|pine|redwood|kiefer|grenen|grenenhout|furu|tall)/.test(p)) species.add("pine");
    else if (/(gran|spruce|whitewood|fichte|vuren|vurenhout)/.test(p)) species.add("spruce");
    else unknown.push(part.trim());
  }
  return { species: [...species], unknown };
}

// ---------------------------------------------------------------------------
// Numbers, money and currency
// ---------------------------------------------------------------------------
const currencySymbols: [RegExp, Currency][] = [
  [/€|\beur\b|\beuro?s?\b/i, "EUR"],
  [/£|\bgbp\b/i, "GBP"],
  [/\bsek\b/i, "SEK"],
  [/\bnok\b/i, "NOK"],
  [/\bdkk\b|\bkr\.?(?=\s|$)|\bkroner\b/i, "DKK"],
];

/**
 * Reads a number in Danish or English notation, with optional currency and
 * multiplier: "1.250.000,50", "1,250,000.50", "€ 2,5 mio", "3.2m", "750k", "1 250 000 kr".
 */
export function parseAmount(v: Cell): { value: number; currency: Currency | null } | null | undefined {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") return Number.isFinite(v) ? { value: v, currency: null } : undefined;
  let s = cellText(v);
  if (!s) return null;
  let currency: Currency | null = null;
  for (const [re, code] of currencySymbols) {
    if (re.test(s)) {
      currency = code;
      s = s.replace(re, " ");
      break;
    }
  }
  let multiplier = 1;
  const mult = s.match(/(mia\.?|mrd\.?|bn|milliard(er)?|mio\.?|mill?\.?|million(er)?|m|k|t|tusind)\s*$/i);
  if (mult) {
    const w = mult[1].toLowerCase();
    multiplier = /^(mia|mrd|bn|milliard)/.test(w) ? 1e9 : /^(mio|mil|m)/.test(w) ? 1e6 : 1e3;
    s = s.slice(0, mult.index);
  }
  s = s.replace(/[\s ']/g, "");
  if (!s) return undefined;
  const negative = /^-/.test(s);
  s = s.replace(/^[-+]/, "");
  if (!/^[\d.,]+$/.test(s)) return undefined;

  const lastDot = s.lastIndexOf(".");
  const lastComma = s.lastIndexOf(",");
  let normalized: string;
  if (lastDot >= 0 && lastComma >= 0) {
    // Both present: the last one is the decimal separator.
    normalized = lastComma > lastDot ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (lastComma >= 0) {
    // Only commas: "1,250,000" = thousands; "2,5" = decimal.
    normalized = /^\d{1,3}(,\d{3})+$/.test(s) && multiplier === 1 ? s.replace(/,/g, "") : s.replace(",", ".");
  } else if (lastDot >= 0) {
    // Only dots: "1.250.000" = thousands; "2.5" = decimal.
    normalized = /^\d{1,3}(\.\d{3})+$/.test(s) && multiplier === 1 ? s.replace(/\./g, "") : s;
  } else {
    normalized = s;
  }
  if (!/^\d+(\.\d+)?$/.test(normalized)) return undefined;
  const value = Number(normalized) * multiplier * (negative ? -1 : 1);
  return Number.isFinite(value) ? { value: Math.round(value * 100) / 100, currency } : undefined;
}

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------
const pad = (n: number) => String(n).padStart(2, "0");

function validIso(y: number, m: number, d: number): string | undefined {
  if (y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1) return undefined;
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return d > last ? undefined : `${y}-${pad(m)}-${pad(d)}`;
}

const monthNames: Record<string, number> = {
  jan: 1, januar: 1, january: 1, januari: 1, feb: 2, februar: 2, february: 2, februari: 2, mar: 3, marts: 3, march: 3, maart: 3,
  apr: 4, april: 4, maj: 5, may: 5, mei: 5, jun: 6, juni: 6, june: 6, jul: 7, juli: 7, july: 7, aug: 8, august: 8, augustus: 8,
  sep: 9, sept: 9, september: 9, okt: 10, oktober: 10, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
};

/**
 * Dates as Excel gives them (Date objects or serial numbers) or typed:
 * "15-03-2026", "15.03.2026", "15/3/26", "2026-03-15", "marts 2026", "03/2026".
 * Month-only values become the 1st of that month. Day-first is assumed (European).
 */
export function parseDate(v: Cell): string | null | undefined {
  if (v === null || v === undefined || v === "") return null;
  if (v instanceof Date) {
    return Number.isNaN(v.getTime()) ? undefined : validIso(v.getUTCFullYear(), v.getUTCMonth() + 1, v.getUTCDate());
  }
  if (typeof v === "number") {
    // Excel serial date (days since 1899-12-30)
    if (v < 1 || v > 80000) return undefined;
    const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000);
    return validIso(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  }
  const s = cellText(v).toLowerCase();
  if (!s) return null;
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return validIso(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2}|\d{4})$/);
  if (m) {
    const y = m[3].length === 2 ? 2000 + +m[3] : +m[3];
    return validIso(y, +m[2], +m[1]);
  }
  m = s.match(/^(\d{1,2})[./-](\d{4})$/);
  if (m) return validIso(+m[2], +m[1], 1);
  m = s.match(/^(?:(\d{1,2})\.?\s+)?([a-zæøå]+)\.?\s+(\d{4})$/);
  if (m && monthNames[m[2]]) return validIso(+m[3], monthNames[m[2]], m[1] ? +m[1] : 1);
  return undefined;
}

// ---------------------------------------------------------------------------
// Address
// ---------------------------------------------------------------------------
const postalPatterns: Record<string, RegExp> = {
  NL: /^(\d{4}\s?[A-Za-z]{2})$/,
  BE: /^(\d{4})$/,
  LU: /^((?:L-?)?\d{4})$/i,
  DK: /^((?:DK-?)?\d{4})$/i,
  NO: /^((?:N-?|NO-?)?\d{4})$/i,
  SE: /^((?:S-?|SE-?)?\d{3}\s?\d{2})$/i,
  DE: /^((?:D-?|DE-?)?\d{5})$/i,
  FI: /^((?:FI-?)?\d{5})$/i,
  PL: /^(\d{2}-\d{3})$/,
};
const anyPostal = /^((?:[A-Z]{1,2}-)?\d{4}\s?[A-Z]{2}|(?:[A-Z]{1,2}-)?\d{3}\s?\d{2}|(?:[A-Z]{1,2}-)?\d{4,5}|\d{2}-\d{3})$/i;

function splitPostalCity(part: string, country: string | null): { postal: string; city: string } | null {
  const tokens = part.trim().split(/\s+/);
  const re = (country && postalPatterns[country]) || anyPostal;
  // Try the first one or two tokens as the postal code ("1234 AB Amsterdam", "123 45 Malmö").
  for (const n of [2, 1]) {
    if (tokens.length <= n) continue;
    const candidate = tokens.slice(0, n).join(" ");
    if (re.test(candidate)) return { postal: candidate.toUpperCase(), city: tokens.slice(n).join(" ") };
  }
  return null;
}

/**
 * "Keizersgracht 123, 1015 CJ Amsterdam" → street, postal code, city.
 * When the address cannot be split safely, everything goes into `street`.
 */
export function splitAddress(v: Cell, country: string | null): { street: string | null; postal_code: string | null; city: string | null; split: boolean } {
  const s = cellText(v).replace(/\s*\n\s*/g, ", ");
  if (!s) return { street: null, postal_code: null, city: null, split: true };
  const parts = s.split(",").map((p) => p.trim()).filter(Boolean);
  // Drop a trailing country name ("…, 1000 Brussel, Belgium").
  if (parts.length > 1 && parseCountry(parts[parts.length - 1])) parts.pop();

  for (let i = parts.length - 1; i >= 1; i--) {
    const pc = splitPostalCity(parts[i], country);
    if (pc) {
      return { street: parts.slice(0, i).join(", ") || null, postal_code: pc.postal, city: pc.city || null, split: true };
    }
  }
  // No comma: "Hovedgaden 12 8000 Aarhus"
  if (parts.length === 1) {
    const m = s.match(/^(.*?\d+[a-zA-Z]?)\s+(.+)$/);
    if (m) {
      const pc = splitPostalCity(m[2], country);
      if (pc && pc.city) return { street: m[1], postal_code: pc.postal, city: pc.city, split: true };
    }
  }
  return { street: s.slice(0, 200), postal_code: null, city: null, split: false };
}
