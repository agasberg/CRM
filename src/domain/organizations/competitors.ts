/**
 * Competitors on a customer (fase 14): who else supplies the customer.
 *
 * One of four answers (organizations.competitor_status):
 *   null            Ikke udfyldt: nobody has asked yet
 *   "unknown"       Ved ikke / ikke kendt: we asked, but do not know
 *   "sole_supplier" Ingen – vi er eneleverandør
 *   "known"         The suppliers are known: one or more competitors from the
 *                   list (Indstillinger → Konkurrenter) and/or "Egen produktion",
 *                   optionally with one competitor marked as the main supplier.
 * The database refuses combinations that do not make sense (see the migration
 * 20261214000001_competitors.sql); resolveCompetitors gives the user a message first.
 */
import type { ValidationKey } from "@/domain/validation";
import type { Messages } from "@/i18n/messages";

export const COMPETITOR_STATUSES = ["unknown", "sole_supplier", "known"] as const;
export type CompetitorStatus = (typeof COMPETITOR_STATUSES)[number];

export type CompetitorValues = {
  competitor_status: CompetitorStatus | null;
  competitor_ids: string[];
  main_competitor_id: string | null;
  own_production: boolean;
};

/**
 * Makes the four form fields consistent. Ticking a supplier means "known",
 * even if the radio button was not changed (forms without JavaScript).
 */
export function resolveCompetitors(input: CompetitorValues): { ok: true; value: CompetitorValues } | { ok: false; error: ValidationKey } {
  const ids = [...new Set(input.competitor_ids)];
  const hasSuppliers = ids.length > 0 || input.own_production;
  const status = input.competitor_status;

  if ((status === "unknown" || status === "sole_supplier") && hasSuppliers) return { ok: false, error: "competitorsConflict" };
  if (status === "known" && !hasSuppliers) return { ok: false, error: "chooseSupplier" };

  if (!hasSuppliers) {
    return { ok: true, value: { competitor_status: status, competitor_ids: [], main_competitor_id: null, own_production: false } };
  }
  const main = input.main_competitor_id && ids.includes(input.main_competitor_id) ? input.main_competitor_id : null;
  return { ok: true, value: { competitor_status: "known", competitor_ids: ids, main_competitor_id: main, own_production: input.own_production } };
}

/** URL value of the "Konkurrent" filter in the customer list (besides a competitor's id). */
export const competitorFilters = {
  "ikke-udfyldt": "not_filled",
  "ved-ikke": "unknown",
  ene: "sole_supplier",
  egen: "own_production",
} as const;
export type CompetitorFilterKey = keyof typeof competitorFilters;

export type CompetitorName = { id: string; name: string; is_active?: boolean };

/**
 * The answer as words, for the customer card, the meeting page and Excel:
 * "Konkurrent 2 (hovedleverandør), Konkurrent 4, Egen produktion".
 */
export function describeCompetitors(
  org: CompetitorValues,
  competitors: CompetitorName[],
  t: { notFilled: string; unknown: string; sole_supplier: string; ownProduction: string; main: (name: string) => string; removed: string },
): string {
  if (org.competitor_status === null) return t.notFilled;
  if (org.competitor_status === "unknown") return t.unknown;
  if (org.competitor_status === "sole_supplier") return t.sole_supplier;
  const byId = new Map(competitors.map((c) => [c.id, c.name]));
  const ordered = [...org.competitor_ids].sort((a, b) =>
    a === org.main_competitor_id ? -1 : b === org.main_competitor_id ? 1 : (byId.get(a) ?? "").localeCompare(byId.get(b) ?? "", "da"),
  );
  const names = ordered.map((id) => {
    const name = byId.get(id) ?? t.removed;
    return id === org.main_competitor_id ? t.main(name) : name;
  });
  if (org.own_production) names.push(t.ownProduction);
  return names.join(", ");
}

/** The words describeCompetitors needs, from the user's dictionary. */
export function competitorWords(m: Messages) {
  const c = m.competitors;
  return {
    notFilled: c.status.notFilled,
    unknown: c.status.unknown,
    sole_supplier: c.status.sole_supplier,
    ownProduction: c.ownProduction,
    main: c.main,
    removed: c.removed,
  };
}

/** The four competitor columns of a customer row, typed. */
export function competitorValues(org: {
  competitor_status: string | null;
  competitor_ids: string[] | null;
  main_competitor_id: string | null;
  own_production: boolean | null;
}): CompetitorValues {
  return {
    competitor_status: (COMPETITOR_STATUSES as readonly string[]).includes(org.competitor_status ?? "")
      ? (org.competitor_status as CompetitorStatus)
      : null,
    competitor_ids: org.competitor_ids ?? [],
    main_competitor_id: org.main_competitor_id,
    own_production: org.own_production ?? false,
  };
}

/** The words for a value of the "Konkurrent" filter (for the filter list and Excel). */
export function competitorFilterLabel(m: Messages, value: string, competitors: { id: string; name: string }[]): string {
  const t = m.competitors.filter;
  const special = competitorFilters[value as CompetitorFilterKey];
  if (special === "not_filled") return t.notFilled;
  if (special === "unknown") return t.unknown;
  if (special === "sole_supplier") return t.sole;
  if (special === "own_production") return t.own;
  return competitors.find((c) => c.id === value)?.name ?? m.competitors.removed;
}
