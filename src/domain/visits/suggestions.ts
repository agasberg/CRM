/**
 * "Forslag til kontakt" on the front page: which active customers to visit first.
 *   1. Never visited first (largest potential first).
 *   2. Then overdue, by how far over their OWN class interval they are:
 *      an A customer 2 months late (interval 3) ranks above a C customer
 *      1 month late (interval 12).
 * Everything is per customer: a visit to any contact person resets the clock.
 */
export type SuggestionInput = {
  id: string;
  visit_state: string | null;
  next_visit_on: string | null;
  /** Date the class interval required the visit (set when a planned visit is later than that). */
  due_by_class_on?: string | null;
  visit_interval_months: number | null;
  annual_potential_amount: number | null;
};

const dayMs = 86400000;

export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((Date.parse(`${toIso}T00:00:00Z`) - Date.parse(`${fromIso}T00:00:00Z`)) / dayMs);
}

/**
 * The date the customer became overdue. When a visit is planned too late the
 * class due date counts, not the planned date (a plan must not hide the delay).
 */
export function overdueSince(s: Pick<SuggestionInput, "next_visit_on" | "due_by_class_on">): string | null {
  return s.due_by_class_on ?? s.next_visit_on;
}

/** How overdue relative to the interval: 0.5 = half an interval late. */
export function overdueRatio(s: SuggestionInput, today: string): number {
  if (s.visit_state === "never_visited") return Number.POSITIVE_INFINITY;
  const due = overdueSince(s);
  if (!due || !s.visit_interval_months) return 0;
  return daysBetween(due, today) / (s.visit_interval_months * 30.44);
}

export function rankSuggestions<T extends SuggestionInput>(rows: T[], today: string): T[] {
  return rows
    .filter((r) => r.visit_state === "overdue" || r.visit_state === "never_visited")
    .map((r) => ({ r, ratio: overdueRatio(r, today) }))
    .sort((a, b) => {
      if (a.ratio !== b.ratio) return b.ratio - a.ratio;
      return (b.r.annual_potential_amount ?? 0) - (a.r.annual_potential_amount ?? 0);
    })
    .map((x) => x.r);
}
