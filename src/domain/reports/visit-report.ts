/**
 * "Besøg til tiden": how many active customers are visited on time,
 * per customer class and per account manager.
 *
 * On time = "I orden" or "Snart" (not yet due). Customers without fixed
 * visits ("Ingen faste besøg") are counted separately and not in the percentage.
 */
export type ReportRow = {
  account_manager_id: string | null;
  account_manager_name: string | null;
  customer_class: "A" | "B" | "C" | null;
  visit_state: string | null;
};

export type Counts = {
  customers: number; // with fixed visits
  onTime: number;
  dueSoon: number;
  overdue: number;
  neverVisited: number;
  exempt: number;
  /** Share on time, 0–100, or null when there are no customers with fixed visits. */
  pct: number | null;
};

const empty = (): Counts => ({ customers: 0, onTime: 0, dueSoon: 0, overdue: 0, neverVisited: 0, exempt: 0, pct: null });

function add(c: Counts, state: string | null) {
  switch (state) {
    case "ok": c.customers++; c.onTime++; break;
    case "due_soon": c.customers++; c.onTime++; c.dueSoon++; break;
    case "overdue": c.customers++; c.overdue++; break;
    case "never_visited": c.customers++; c.neverVisited++; break;
    case "exempt": c.exempt++; break;
    default: break; // "none": not an active customer
  }
}

function finish(c: Counts): Counts {
  return { ...c, pct: c.customers ? Math.round((c.onTime / c.customers) * 100) : null };
}

export const classes = ["A", "B", "C"] as const;

export type OwnerLine = {
  id: string | null;
  name: string;
  total: Counts;
  byClass: Record<(typeof classes)[number], Counts>;
  physicalVisits90d: number;
  physicalVisits12m: number;
};

export function visitReport(
  rows: ReportRow[],
  visits: { owner_id: string; occurred_on: string }[] = [],
  today = new Date().toISOString().slice(0, 10),
  noOwnerName = "Ingen ansvarlig",
  locale = "da",
) {
  const total = empty();
  const byClass = { A: empty(), B: empty(), C: empty() };
  const owners = new Map<string, { id: string | null; name: string; total: Counts; byClass: Record<"A" | "B" | "C", Counts> }>();

  for (const r of rows) {
    add(total, r.visit_state);
    if (r.customer_class) add(byClass[r.customer_class], r.visit_state);
    const key = r.account_manager_id ?? "";
    if (!owners.has(key)) owners.set(key, { id: r.account_manager_id, name: r.account_manager_name ?? noOwnerName, total: empty(), byClass: { A: empty(), B: empty(), C: empty() } });
    const o = owners.get(key)!;
    add(o.total, r.visit_state);
    if (r.customer_class) add(o.byClass[r.customer_class], r.visit_state);
  }

  const d = new Date(`${today}T00:00:00Z`);
  const minus = (days: number) => new Date(d.getTime() - days * 86400000).toISOString().slice(0, 10);
  const from90 = minus(90);
  const from12m = minus(365);
  const count = (id: string | null, from: string) => visits.filter((v) => v.owner_id === id && v.occurred_on > from && v.occurred_on <= today).length;

  const ownerLines: OwnerLine[] = [...owners.values()]
    .map((o) => ({
      id: o.id,
      name: o.name,
      total: finish(o.total),
      byClass: { A: finish(o.byClass.A), B: finish(o.byClass.B), C: finish(o.byClass.C) },
      physicalVisits90d: count(o.id, from90),
      physicalVisits12m: count(o.id, from12m),
    }))
    .sort((a, b) => (a.id === null ? 1 : b.id === null ? -1 : a.name.localeCompare(b.name, locale)));

  return {
    total: finish(total),
    byClass: { A: finish(byClass.A), B: finish(byClass.B), C: finish(byClass.C) },
    owners: ownerLines,
  };
}
