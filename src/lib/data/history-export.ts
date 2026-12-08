import "server-only";
import { createClient } from "@/lib/supabase/server";
import { applyListFilters } from "@/lib/data/organizations";
import type { ListParams } from "@/domain/organizations/list-params";
import type { Messages } from "@/i18n/messages";
import type { Locale } from "@/i18n/locales";
import { formatNumber } from "@/lib/format";
import type {
  AuditEntry, HistoryCustomer, HistoryData, HistoryInteraction, HistoryOptions, HistorySalesCase, HistoryTask,
} from "@/domain/organizations/history-export";

/** Upper limits, so one export cannot overload the system. */
export const historyLimits = { customers: 5000, rowsPerSheet: 20000 };

const chunk = <T,>(xs: T[], n: number) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));
const idChunk = 150; // keeps each request URL well below server limits

/** The customers for the export: one customer, or everyone matching the list filters. */
export async function historyCustomers(sel: { id: string } | { list: ListParams }): Promise<HistoryCustomer[]> {
  const supabase = await createClient();
  if ("id" in sel) {
    const { data, error } = await supabase.from("organizations").select("id, name, bc_customer_no").eq("id", sel.id).maybeSingle();
    if (error) throw new Error(`Kunne ikke hente kunden: ${error.message}`);
    return data ? [data] : [];
  }
  const out: HistoryCustomer[] = [];
  for (let from = 0; from < historyLimits.customers; from += 1000) {
    let q = supabase.from("organization_overview").select("id, name, bc_customer_no");
    q = applyListFilters(q, sel.list).order("name").order("id").range(from, Math.min(from + 999, historyLimits.customers - 1));
    const { data, error } = await q;
    if (error) throw new Error(`Kunne ikke hente kunder: ${error.message}`);
    out.push(...((data ?? []) as HistoryCustomer[]));
    if ((data ?? []).length < 1000) break;
  }
  return out;
}

/** Collect everything the admin asked for. Deleted records are left out (their deletion is in the change log). */
export async function loadHistory(m: Messages, locale: Locale, customers: HistoryCustomer[], opt: HistoryOptions): Promise<HistoryData> {
  const supabase = await createClient();
  const ids = customers.map((c) => c.id);
  const groups = chunk(ids, idChunk);
  const max = historyLimits.rowsPerSheet;
  const truncated: string[] = [];
  const cap = <T,>(rows: T[], what: string) => {
    if (rows.length <= max) return rows;
    truncated.push(m.excel.info.truncated(what, formatNumber(max, locale)));
    return rows.slice(0, max);
  };
  const want = (p: HistoryOptions["parts"][number]) => opt.parts.includes(p);

  async function interactions(): Promise<HistoryInteraction[]> {
    const rows: HistoryInteraction[] = [];
    for (const g of groups) {
      const { data, error } = await supabase.from("interactions")
        .select("organization_id, occurred_on, type, subject, summary, owner_id, interaction_contacts(contacts(full_name))")
        .in("organization_id", g).is("deleted_at", null).gte("occurred_on", opt.from).lte("occurred_on", opt.to)
        .order("occurred_on").limit(max + 1);
      if (error) throw new Error(`Kunne ikke hente interaktioner: ${error.message}`);
      for (const r of data ?? []) {
        const links = (r.interaction_contacts ?? []) as { contacts: { full_name: string } | null }[];
        rows.push({ ...r, contacts: links.map((l) => l.contacts?.full_name).filter((n): n is string => !!n) });
      }
      if (rows.length > max) break;
    }
    rows.sort((a, b) => (a.occurred_on < b.occurred_on ? -1 : a.occurred_on > b.occurred_on ? 1 : 0));
    return cap(rows, m.excel.history.sheets.interactions);
  }

  // Open cases always; closed ones if they were created or closed in the period.
  async function salesCases(): Promise<HistorySalesCase[]> {
    const rows: HistorySalesCase[] = [];
    const inPeriod = `and(created_at.gte.${opt.from},created_at.lt.${opt.to}T23:59:59.999),and(closed_on.gte.${opt.from},closed_on.lte.${opt.to}),stage.neq.closed`;
    for (const g of groups) {
      const { data, error } = await supabase.from("sales_cases")
        .select("organization_id, title, stage, outcome, amount, final_amount, currency, quote_date, expected_close_date, closed_on, outcome_reason, owner_id, created_at")
        .in("organization_id", g).is("deleted_at", null).or(inPeriod).order("created_at").limit(max + 1);
      if (error) throw new Error(`Kunne ikke hente salgssager: ${error.message}`);
      rows.push(...(data ?? []));
      if (rows.length > max) break;
    }
    return cap(rows, m.excel.history.sheets.salesCases);
  }

  // Reminders and planned visits dated in the period, plus everything still open.
  async function tasks(): Promise<HistoryTask[]> {
    const rows: HistoryTask[] = [];
    for (const g of groups) {
      const [t, v] = await Promise.all([
        supabase.from("tasks").select("organization_id, due_on, type, note, owner_id, completed_at")
          .in("organization_id", g).is("deleted_at", null)
          .or(`and(due_on.gte.${opt.from},due_on.lte.${opt.to}),completed_at.is.null`).limit(max + 1),
        supabase.from("planned_visits").select("organization_id, planned_on, note, responsible_id, status")
          .in("organization_id", g).is("deleted_at", null)
          .or(`and(planned_on.gte.${opt.from},planned_on.lte.${opt.to}),status.eq.planned`).limit(max + 1),
      ]);
      if (t.error) throw new Error(`Kunne ikke hente påmindelser: ${t.error.message}`);
      if (v.error) throw new Error(`Kunne ikke hente planlagte besøg: ${v.error.message}`);
      for (const r of t.data ?? []) {
        rows.push({ organization_id: r.organization_id!, date: r.due_on, kind: "task", type: r.type, note: r.note, owner_id: r.owner_id, done: !!r.completed_at, visitStatus: null });
      }
      for (const r of v.data ?? []) {
        rows.push({ organization_id: r.organization_id, date: r.planned_on, kind: "visit", type: null, note: r.note, owner_id: r.responsible_id, done: r.status !== "planned", visitStatus: r.status });
      }
      if (rows.length > max) break;
    }
    rows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    return cap(rows, m.excel.history.sheets.tasks);
  }

  // The change log is fetched through a database function (admin only), which also
  // finds changes on the customers' contacts, interactions, cases and so on.
  async function audit(): Promise<AuditEntry[]> {
    const rows: AuditEntry[] = [];
    for (const g of chunk(ids, 1000)) {
      const { data, error } = await supabase.rpc("customer_history_audit", { p_org_ids: g, p_from: opt.from, p_to: opt.to });
      if (error) throw new Error(`Kunne ikke hente ændringsloggen: ${error.message}`);
      rows.push(...((data ?? []) as AuditEntry[]));
      if (rows.length > max) break;
    }
    rows.sort((a, b) => (a.occurred_at < b.occurred_at ? -1 : a.occurred_at > b.occurred_at ? 1 : 0));
    return cap(rows, m.excel.history.sheets.audit);
  }

  const [i, s, t, a] = await Promise.all([
    want("interaktioner") ? interactions() : null,
    want("salg") ? salesCases() : null,
    want("opgaver") ? tasks() : null,
    want("log") ? audit() : null,
  ]);
  return { customers, interactions: i, salesCases: s, tasks: t, audit: a, truncated };
}

/** Record the export itself in the change log (who exported what, and when). */
export async function logHistoryExport(customers: HistoryCustomer[], opt: HistoryOptions, filterText: string) {
  const supabase = await createClient();
  await supabase.rpc("log_event", {
    p_action: "export",
    p_table: "organizations",
    // null = several customers (the database accepts it; the generated type does not know).
    p_record_id: (customers.length === 1 ? customers[0].id : null) as string,
    p_details: { kind: "history", customers: customers.length, period: opt.periodText, parts: opt.parts, filters: filterText || null },
  });
}
