import { competitorFilters } from "./competitors";
import { Constants } from "@/lib/supabase/database.types";

/**
 * Customer list: reading search, filters, sorting and page number from the URL.
 * Keeping them in the URL means the browser's back button and bookmarks work.
 */
export const sortColumns = {
  navn: "name",
  klasse: "customer_class",
  status: "status",
  ansvarlig: "account_manager_name",
  by: "city",
  marked: "market",
  /** Sorted in the fixed order of the industry list, so the same industries stand together. */
  branche: "industry",
  seneste: "last_physical_visit_on",
  naeste: "next_visit_on",
  besoeg: "visit_priority",
  salg12: "sales_12m_amount",
  salg24: "sales_24m_amount",
  salg36: "sales_36m_amount",
  m3_12: "sales_12m_volume_m3",
} as const;

export type SortKey = keyof typeof sortColumns;

export const visitFilters = {
  forfalden: ["overdue", "never_visited"],
  aldrig: ["never_visited"],
  snart: ["due_soon"],
  iorden: ["ok"],
  ingen: ["exempt"],
} as const;

export type VisitFilterKey = keyof typeof visitFilters;

/** Industry filter: one of the industries, or "ikke-udfyldt" for customers without one. */
export const industryFilters = [...Constants.public.Enums.industry, "ikke-udfyldt"] as const;

export type IndustryFilterKey = (typeof industryFilters)[number];

export type ListParams = {
  q: string;
  ansvarlig: string;
  klasse: string;
  status: string;
  marked: string;
  /** Industry (branche), see industryFilters. */
  branche: IndustryFilterKey | "";
  besoeg: VisitFilterKey | "";
  /** Top company of a group: show the whole group. */
  koncern: string;
  /** Competitor filter: a competitor's id, or one of competitorFilters (fase 14). */
  konkurrent: string;
  sort: SortKey;
  /** "Ret flere på én gang": show checkboxes in the list. */
  vaelg: boolean;
  retning: "asc" | "desc";
  side: number;
};

type RawParams = Record<string, string | string[] | undefined>;

function one(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v ?? "").trim();
}

export function parseListParams(raw: RawParams): ListParams {
  const sort = one(raw.sort);
  const besoeg = one(raw.besoeg);
  const klasse = one(raw.klasse);
  const status = one(raw.status);
  const page = Number.parseInt(one(raw.side), 10);
  return {
    q: one(raw.q).slice(0, 100),
    ansvarlig: /^[0-9a-f-]{36}$/i.test(one(raw.ansvarlig)) ? one(raw.ansvarlig) : "",
    klasse: ["A", "B", "C"].includes(klasse) ? klasse : "",
    status: ["prospect", "active", "inactive"].includes(status) ? status : "",
    marked: one(raw.marked).slice(0, 100),
    branche: (industryFilters as readonly string[]).includes(one(raw.branche)) ? (one(raw.branche) as IndustryFilterKey) : "",
    besoeg: besoeg in visitFilters ? (besoeg as VisitFilterKey) : "",
    koncern: /^[0-9a-f-]{36}$/i.test(one(raw.koncern)) ? one(raw.koncern) : "",
    konkurrent: one(raw.konkurrent) in competitorFilters || /^[0-9a-f-]{36}$/i.test(one(raw.konkurrent)) ? one(raw.konkurrent) : "",
    sort: sort in sortColumns ? (sort as SortKey) : "navn",
    vaelg: one(raw.vaelg) === "1",
    retning: one(raw.retning) === "desc" ? "desc" : "asc",
    side: Number.isFinite(page) && page > 0 ? page : 1,
  };
}

/** Builds a query string from params, leaving out defaults. */
export function toQueryString(params: Partial<ListParams>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === "" || v === undefined || v === null) continue;
    if (k === "sort" && v === "navn") continue;
    if (k === "retning" && v === "asc") continue;
    if (k === "side" && v === 1) continue;
    if (k === "vaelg") { if (v === true) sp.set(k, "1"); continue; }
    sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
}

/** Escape characters that have special meaning in SQL LIKE patterns. */
export function escapeLike(input: string): string {
  return input.replace(/[\\%_]/g, (c) => `\\${c}`);
}

/**
 * Wraps a value for a PostgREST "or" filter, so commas, dots and brackets in
 * what the user typed cannot change the filter.
 */
export function quoteFilterValue(value: string): string {
  return `"${value.replace(/["\\]/g, (c) => `\\${c}`)}"`;
}
