/**
 * "Konkurrenter" report (fase 17): who supplies our customers, and how well
 * the competitor field is filled in.
 *
 * Built from the competitor answer on each customer (see
 * src/domain/organizations/competitors.ts):
 *   - fill-in rate: share of customers where somebody has answered (any answer,
 *     also "Ved ikke"), in total, per class, per account manager and per market
 *   - per competitor: number of customers, how many have it as main supplier,
 *     its share of the customers where the suppliers are known, per class and
 *     the markets where it is seen most.
 */
import { competitorValues } from "@/domain/organizations/competitors";

export const reportClasses = ["A", "B", "C"] as const;
export type ReportClass = (typeof reportClasses)[number];

export type CompetitorReportRow = {
  account_manager_id: string | null;
  account_manager_name: string | null;
  customer_class: string | null;
  market: string | null;
  competitor_status: string | null;
  competitor_ids: string[] | null;
  main_competitor_id: string | null;
  own_production: boolean | null;
};

export type Fill = {
  customers: number;
  /** Somebody has answered (also "Ved ikke"). */
  filled: number;
  notFilled: number;
  unknown: number;
  sole: number;
  known: number;
  /** filled / customers, 0–100, or null without customers. */
  pct: number | null;
};

export type CompetitorStat = {
  id: string;
  name: string;
  isActive: boolean;
  customers: number;
  /** Customers where this competitor is marked as main supplier. */
  main: number;
  /** customers / customers with known suppliers, 0–100, or null. */
  sharePct: number | null;
  byClass: Record<ReportClass, number>;
  /** The markets with most customers, most first (at most 3). */
  topMarkets: { market: string; customers: number }[];
};

export type GroupFill = { key: string | null; label: string; fill: Fill };

export type CompetitorReport = {
  total: Fill;
  byClass: Record<ReportClass, Fill>;
  ownProduction: number;
  /** Customers that name competitors which are no longer in the list. */
  removed: number;
  competitors: CompetitorStat[];
  owners: GroupFill[];
  markets: (GroupFill & { top: { id: string; name: string; customers: number } | null })[];
};

const emptyFill = (): Fill => ({ customers: 0, filled: 0, notFilled: 0, unknown: 0, sole: 0, known: 0, pct: null });
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : null);

function addFill(f: Fill, status: string | null) {
  f.customers++;
  if (status === "unknown") f.unknown++;
  else if (status === "sole_supplier") f.sole++;
  else if (status === "known") f.known++;
  else { f.notFilled++; return; }
  f.filled++;
}

function finish(f: Fill): Fill {
  return { ...f, pct: pct(f.filled, f.customers) };
}

const isClass = (c: string | null): c is ReportClass => (reportClasses as readonly string[]).includes(c ?? "");

/**
 * @param competitors all competitors (active and inactive) from Indstillinger
 * @param texts labels for rows without an account manager or market
 * @param locale for sorting names
 */
export function competitorReport(
  rows: CompetitorReportRow[],
  competitors: { id: string; name: string; is_active: boolean }[],
  texts: { noOwner: string; noMarket: string },
  locale = "da",
): CompetitorReport {
  const total = emptyFill();
  const byClass = { A: emptyFill(), B: emptyFill(), C: emptyFill() } as Record<ReportClass, Fill>;
  const owners = new Map<string | null, { label: string; fill: Fill }>();
  const markets = new Map<string | null, { label: string; fill: Fill; counts: Map<string, number> }>();
  const stats = new Map(
    competitors.map((c) => [
      c.id,
      { id: c.id, name: c.name, isActive: c.is_active, customers: 0, main: 0, byClass: { A: 0, B: 0, C: 0 }, markets: new Map<string, number>() },
    ]),
  );
  let ownProduction = 0;
  let removed = 0;

  for (const row of rows) {
    const v = competitorValues(row);
    const status = v.competitor_status;
    addFill(total, status);
    if (isClass(row.customer_class)) addFill(byClass[row.customer_class], status);

    const ownerKey = row.account_manager_id;
    if (!owners.has(ownerKey)) owners.set(ownerKey, { label: row.account_manager_name ?? texts.noOwner, fill: emptyFill() });
    addFill(owners.get(ownerKey)!.fill, status);

    const market = row.market?.trim() || null;
    if (!markets.has(market)) markets.set(market, { label: market ?? texts.noMarket, fill: emptyFill(), counts: new Map() });
    const m = markets.get(market)!;
    addFill(m.fill, status);

    if (status !== "known") continue;
    if (v.own_production) ownProduction++;
    let hasRemoved = false;
    for (const id of v.competitor_ids) {
      const s = stats.get(id);
      if (!s) { hasRemoved = true; continue; }
      s.customers++;
      if (id === v.main_competitor_id) s.main++;
      if (isClass(row.customer_class)) s.byClass[row.customer_class]++;
      if (market) s.markets.set(market, (s.markets.get(market) ?? 0) + 1);
      m.counts.set(id, (m.counts.get(id) ?? 0) + 1);
    }
    if (hasRemoved) removed++;
  }

  const byName = (a: string, b: string) => a.localeCompare(b, locale);
  const competitorsOut: CompetitorStat[] = [...stats.values()]
    // An inactive competitor is only shown while customers still name it.
    .filter((s) => s.isActive || s.customers > 0)
    .map((s) => ({
      id: s.id,
      name: s.name,
      isActive: s.isActive,
      customers: s.customers,
      main: s.main,
      sharePct: pct(s.customers, total.known),
      byClass: s.byClass,
      topMarkets: [...s.markets.entries()]
        .sort((a, b) => b[1] - a[1] || byName(a[0], b[0]))
        .slice(0, 3)
        .map(([market, customers]) => ({ market, customers })),
    }))
    .sort((a, b) => b.customers - a.customers || b.main - a.main || byName(a.name, b.name));

  const groupSort = (a: GroupFill, b: GroupFill) =>
    (a.key === null ? 1 : 0) - (b.key === null ? 1 : 0) || b.fill.customers - a.fill.customers || byName(a.label, b.label);

  return {
    total: finish(total),
    byClass: { A: finish(byClass.A), B: finish(byClass.B), C: finish(byClass.C) },
    ownProduction,
    removed,
    competitors: competitorsOut,
    owners: [...owners.entries()].map(([key, o]) => ({ key, label: o.label, fill: finish(o.fill) })).sort(groupSort),
    markets: [...markets.entries()]
      .map(([key, o]) => {
        const best = [...o.counts.entries()].sort((a, b) => b[1] - a[1] || byName(stats.get(a[0])!.name, stats.get(b[0])!.name))[0];
        return {
          key,
          label: o.label,
          fill: finish(o.fill),
          top: best ? { id: best[0], name: stats.get(best[0])!.name, customers: best[1] } : null,
        };
      })
      .sort(groupSort),
  };
}
