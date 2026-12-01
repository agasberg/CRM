import "server-only";
import { createClient } from "@/lib/supabase/server";
import { addDaysIso, toDanishIsoDate } from "@/lib/format";
import { rankSuggestions } from "@/domain/visits/suggestions";

/**
 * Data for the front page "I dag".
 * scope "mine" = customers I am responsible for / reminders and visits that are mine.
 * scope "alle" = everything (useful when there are more users).
 */
export type Scope = "mine" | "alle";

export async function getDashboard(userId: string, scope: Scope, month: string) {
  const supabase = await createClient();
  const today = toDanishIsoDate();
  const monthStart = `${month}-01`;
  const [y, m] = month.split("-").map(Number);
  const monthEnd = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  // Calendar grid shows whole weeks: include up to 6 days before/after the month.
  const gridStart = addDaysIso(monthStart, -6);
  const gridEnd = addDaysIso(monthEnd, 6);
  const mine = scope === "mine";
  const yearStart = `${today.slice(0, 4)}-01-01`;

  let overview = supabase
    .from("organization_overview")
    .select("id, name, city, customer_class, visit_state, next_visit_on, visit_interval_months, annual_potential_amount, annual_potential_currency, last_contact_on, last_contact_type, last_physical_visit_on, account_manager_id")
    .eq("status", "active")
    .in("visit_state", ["overdue", "never_visited"]);
  if (mine) overview = overview.eq("account_manager_id", userId);

  let reviews = supabase
    .from("organizations")
    .select("id, name, visit_exemption_reason, visit_review_on")
    .eq("visit_policy", "none")
    .lte("visit_review_on", today)
    .order("visit_review_on");
  if (mine) reviews = reviews.eq("account_manager_id", userId);

  let tasks = supabase
    .from("tasks")
    .select("id, type, due_on, due_time, note, organization_id, completed_at, organizations(name)")
    .is("completed_at", null)
    .lte("due_on", addDaysIso(today, 7))
    .order("due_on")
    .order("due_time", { nullsFirst: false });
  if (mine) tasks = tasks.eq("owner_id", userId);

  let calTasks = supabase
    .from("tasks")
    .select("id, type, due_on, due_time, note, organization_id, completed_at, organizations(name)")
    .gte("due_on", gridStart)
    .lte("due_on", gridEnd);
  if (mine) calTasks = calTasks.eq("owner_id", userId);

  let calVisits = supabase
    .from("planned_visits")
    .select("id, planned_on, note, organization_id, organizations(name)")
    .eq("status", "planned")
    .gte("planned_on", gridStart < today ? gridStart : today)
    .lte("planned_on", gridEnd > addDaysIso(today, 30) ? gridEnd : addDaysIso(today, 30))
    .order("planned_on");
  if (mine) calVisits = calVisits.eq("responsible_id", userId);

  let calLogs = supabase
    .from("interactions")
    .select("id, type, occurred_on, subject, organization_id, organizations(name)")
    .neq("type", "note")
    .gte("occurred_on", gridStart)
    .lte("occurred_on", gridEnd)
    .limit(1000);
  if (mine) calLogs = calLogs.eq("owner_id", userId);

  let cases = supabase.from("sales_cases").select("stage, outcome, amount, currency, closed_on, final_amount");
  if (mine) cases = cases.eq("owner_id", userId);

  const [o, r, t, ct, cv, cl, sc] = await Promise.all([overview, reviews, tasks, calTasks, calVisits, calLogs, cases]);
  for (const res of [o, r, t, ct, cv, cl, sc]) {
    if (res.error) throw new Error(`Kunne ikke hente forsiden: ${res.error.message}`);
  }

  const needVisit = o.data ?? [];
  const ranked = rankSuggestions(needVisit, today);
  const openTasks = t.data ?? [];
  const allCases = sc.data ?? [];
  const closedThisYear = allCases.filter((c) => c.stage === "closed" && c.closed_on && c.closed_on >= yearStart);

  return {
    today,
    gridStart,
    gridEnd,
    kpis: {
      overdue: needVisit.filter((x) => x.visit_state === "overdue").length,
      neverVisited: needVisit.filter((x) => x.visit_state === "never_visited").length,
      tasksToday: openTasks.filter((x) => x.due_on === today).length,
      tasksLate: openTasks.filter((x) => x.due_on < today).length,
      openLeads: allCases.filter((c) => c.stage === "lead").length,
      openOpportunities: allCases.filter((c) => c.stage === "opportunity").length,
      // Sums per currency (no conversion between currencies).
      opportunityValue: sumByCurrency(allCases.filter((c) => c.stage === "opportunity").map((c) => ({ currency: c.currency, amount: c.amount }))),
      won: closedThisYear.filter((c) => c.outcome === "won").length,
      wonValue: sumByCurrency(closedThisYear.filter((c) => c.outcome === "won").map((c) => ({ currency: c.currency, amount: c.final_amount }))),
      lost: closedThisYear.filter((c) => c.outcome === "lost").length,
      cancelled: closedThisYear.filter((c) => c.outcome === "cancelled").length,
    },
    suggestions: ranked,
    reviews: r.data ?? [],
    tasks: openTasks,
    plannedNext30: (cv.data ?? []).filter((v) => v.planned_on >= today && v.planned_on <= addDaysIso(today, 30)),
    calendar: {
      visits: (cv.data ?? []).filter((v) => v.planned_on >= gridStart && v.planned_on <= gridEnd),
      tasks: ct.data ?? [],
      logs: cl.data ?? [],
    },
  };
}

function sumByCurrency(rows: { currency: string; amount: number | null }[]): { currency: string; amount: number }[] {
  const map = new Map<string, number>();
  for (const r of rows) map.set(r.currency, (map.get(r.currency) ?? 0) + (r.amount ?? 0));
  return [...map.entries()].map(([currency, amount]) => ({ currency, amount })).sort((a, b) => (a.currency === "DKK" ? -1 : b.currency === "DKK" ? 1 : 0));
}

export type Dashboard = Awaited<ReturnType<typeof getDashboard>>;
