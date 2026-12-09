/**
 * Excel export of customer history (admin): interactions, sales cases,
 * reminders and planned visits, and the change log with old and new values.
 * One sheet per subject, plus "Om udtrækket" with the period and filters.
 * Pure functions: the data is fetched in src/lib/data/history-export.ts.
 * Texts come from the dictionaries (excel.history, audit).
 */
import type { Messages } from "@/i18n/messages";
import { addDaysIso, formatDate } from "@/lib/format";
import type { Locale } from "@/i18n/locales";
import type { Database } from "@/lib/supabase/database.types";

type Enums = Database["public"]["Enums"];

// ---- Options: period and what to include ---------------------------------------------------

export const historyParts = ["interaktioner", "salg", "opgaver", "log"] as const;
export type HistoryPart = (typeof historyParts)[number];

export const historyPeriods = ["12m", "36m", "aar", "alt", "egen"] as const;
export type HistoryPeriod = (typeof historyPeriods)[number];

export type HistoryOptions = { from: string; to: string; periodText: string; parts: HistoryPart[] };

const isoDate = /^\d{4}-\d{2}-\d{2}$/;

/** Read period and parts from the URL. `today` is the Danish date (YYYY-MM-DD). */
export function parseHistoryOptions(m: Messages, locale: Locale, sp: URLSearchParams, today: string): HistoryOptions | { error: string } {
  const e = m.customers.history.errors;
  const parts = sp.getAll("med").filter((p): p is HistoryPart => (historyParts as readonly string[]).includes(p));
  if (parts.length === 0) return { error: e.pickPart };
  const period = (sp.get("periode") ?? "12m") as HistoryPeriod;
  const dd = (d: string) => formatDate(d, locale);
  let from: string;
  let to = today;
  switch (period) {
    case "12m": from = addDaysIso(today, -365); break;
    case "36m": from = addDaysIso(today, -3 * 365); break;
    case "aar": from = `${today.slice(0, 4)}-01-01`; break;
    case "alt": from = "2000-01-01"; break;
    case "egen": {
      const f = sp.get("fra") ?? "";
      const t = sp.get("til") ?? "";
      if (!isoDate.test(f) || !isoDate.test(t)) return { error: e.pickDates };
      if (f > t) return { error: e.order };
      from = f; to = t; break;
    }
    default: return { error: m.excel.history.unknownPeriod };
  }
  const periodText = period === "alt" ? m.excel.history.all : `${dd(from)} – ${dd(to)}`;
  return { from, to, periodText, parts };
}

// ---- Change log: one row per changed field ---------------------------------------------------

export type AuditEntry = {
  occurred_at: string; user_id: string | null; action: string; table_name: string;
  record_id: string | null; organization_id: string | null; changes: unknown;
};

/** What an inserted or deleted record was, in a few words. */
function describe(c: Record<string, unknown>): string {
  for (const k of ["name", "full_name", "title", "subject", "file_name", "note"]) {
    if (typeof c[k] === "string" && c[k]) return String(c[k]).slice(0, 200);
  }
  if (typeof c.type === "string") return c.type;
  return "";
}

/**
 * Excel has no time zones: write the Danish wall-clock time as if it were UTC,
 * so 14:05 in Copenhagen shows as 14:05 in Excel.
 */
export function danishWallClock(iso: string): Date {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Copenhagen", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return new Date(Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second));
}

/** competitor_status in words ("Ved ikke / ikke kendt" …). */
export function competitorStatusWord(m: Messages, v: string): string {
  const t = m.competitors.status;
  return v === "unknown" ? t.unknown : v === "sole_supplier" ? t.sole_supplier : v === "known" ? t.known.replace(/:$/, "") : v;
}

export type AuditRow = { at: Date; user: string; customer: string; what: string; action: string; field: string; oldValue: string; newValue: string };

export function flattenAudit(
  m: Messages,
  entries: AuditEntry[],
  names: { user: (id: string | null) => string; customer: (id: string | null) => string; competitor?: (id: string) => string },
): AuditRow[] {
  const ids = new Set(["account_manager_id", "owner_id", "responsible_id", "completed_by", "created_by", "updated_by", "deleted_by"]);
  const show = (field: string, v: unknown): string => {
    if (v === null || v === undefined || v === "") return "";
    if (ids.has(field) && typeof v === "string") return names.user(v);
    if (field === "parent_organization_id" && typeof v === "string") return names.customer(v);
    if (field === "main_competitor_id" && typeof v === "string") return names.competitor?.(v) ?? v;
    if (field === "competitor_ids" && Array.isArray(v)) return v.map((id) => names.competitor?.(String(id)) ?? String(id)).join(", ");
    if (field === "competitor_status" && typeof v === "string") return competitorStatusWord(m, v);
    if (typeof v === "boolean") return v ? m.common.yes : m.common.no;
    if (Array.isArray(v)) return v.join(", ");
    if (typeof v === "object") return JSON.stringify(v);
    return String(v).slice(0, 2000);
  };
  const out: AuditRow[] = [];
  for (const e of entries) {
    const base = {
      at: danishWallClock(e.occurred_at), user: names.user(e.user_id), customer: names.customer(e.organization_id),
      what: m.audit.table[e.table_name] ?? e.table_name, action: m.audit.action[e.action] ?? e.action,
    };
    const c = (e.changes && typeof e.changes === "object" ? e.changes : {}) as Record<string, unknown>;
    if ("redacted" in c) { out.push({ ...base, field: "", oldValue: "", newValue: m.audit.redacted }); continue; }
    if (e.action === "insert") { out.push({ ...base, field: "", oldValue: "", newValue: describe(c) }); continue; }
    if (e.action === "hard_delete") { out.push({ ...base, field: "", oldValue: describe(c), newValue: "" }); continue; }
    const fields = Object.entries(c).filter(([k]) => !["created_by", "updated_by", "deleted_by", "updated_at"].includes(k));
    if (fields.length === 0) { out.push({ ...base, field: "", oldValue: "", newValue: "" }); continue; }
    for (const [k, v] of fields) {
      const pair = (v && typeof v === "object" && "old" in v && "new" in v ? v : { old: null, new: v }) as { old: unknown; new: unknown };
      out.push({ ...base, field: m.audit.field[k] ?? k, oldValue: show(k, pair.old), newValue: show(k, pair.new) });
    }
  }
  return out;
}

// ---- The workbook ---------------------------------------------------------------------------

export type HistoryCustomer = { id: string; name: string; bc_customer_no: string | null };
export type HistoryInteraction = {
  organization_id: string; occurred_on: string; type: Enums["interaction_type"]; subject: string | null;
  summary: string | null; owner_id: string; contacts: string[];
};
export type HistorySalesCase = {
  organization_id: string; title: string; stage: Enums["sales_stage"]; outcome: Enums["sales_outcome"] | null;
  amount: number | null; final_amount: number | null; currency: string; quote_date: string | null;
  expected_close_date: string | null; closed_on: string | null; outcome_reason: string | null; owner_id: string; created_at: string;
};
export type HistoryTask = {
  organization_id: string; date: string; kind: "task" | "visit"; type: Enums["task_type"] | null; note: string | null;
  owner_id: string; done: boolean; visitStatus: Enums["planned_visit_status"] | null;
};

export type HistoryData = {
  customers: HistoryCustomer[];
  interactions: HistoryInteraction[] | null;
  salesCases: HistorySalesCase[] | null;
  tasks: HistoryTask[] | null;
  audit: AuditEntry[] | null;
  truncated: string[];
};

export type HistoryMeta = {
  exportedAt: string;
  exportedBy: string;
  periodText: string;
  filterText: string;
  userName: (id: string | null) => string;
  /** Competitor names for the change log (fase 14). */
  competitorName?: (id: string) => string;
};

const day = (v: string | null) => (v ? new Date(`${v.slice(0, 10)}T00:00:00Z`) : null);

type Col<R> = { header: string; width: number; value: (r: R) => string | number | Date | null; kind?: "date" | "datetime" | "amount" | "wrap" };

export async function buildHistoryWorkbook(m: Messages, data: HistoryData, meta: HistoryMeta): Promise<Buffer> {
  const h = m.excel.history;
  const c = h.col;
  const t = m.excel.info;
  const l = m.labels;
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = "CRM";
  const byId = new Map(data.customers.map((c) => [c.id, c]));
  const cname = (id: string | null) => (id ? byId.get(id)?.name ?? h.unknownCustomer : "");
  const bc = (id: string) => byId.get(id)?.bc_customer_no ?? null;

  function sheet<R>(title: string, cols: Col<R>[], rows: R[]) {
    const ws = wb.addWorksheet(title, { views: [{ state: "frozen", ySplit: 1 }] });
    ws.columns = cols.map((c) => ({
      header: c.header, width: c.width,
      style: c.kind === "date" ? { numFmt: "dd-mm-yyyy" } : c.kind === "datetime" ? { numFmt: "dd-mm-yyyy hh:mm" }
        : c.kind === "amount" ? { numFmt: "#,##0" } : c.kind === "wrap" ? { alignment: { wrapText: true, vertical: "top" } } : {},
    }));
    for (const r of rows) ws.addRow(cols.map((c) => c.value(r)));
    const header = ws.getRow(1);
    header.font = { bold: true, color: { argb: "FFFFFFFF" } };
    header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF002B53" } };
    header.alignment = { vertical: "middle", wrapText: true };
    header.height = 30;
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };
  }

  const counts: [string, number][] = [];
  // Created first, so it is the first tab people see. Filled in at the end.
  const info = wb.addWorksheet(t.historySheet);

  if (data.interactions) {
    sheet<HistoryInteraction>(h.sheets.interactions, [
      { header: c.customer, width: 30, value: (r) => cname(r.organization_id) },
      { header: c.bcNo, width: 12, value: (r) => bc(r.organization_id) },
      { header: c.date, width: 12, value: (r) => day(r.occurred_on), kind: "date" },
      { header: c.type, width: 14, value: (r) => l.interactionType[r.type] ?? r.type },
      { header: c.subject, width: 30, value: (r) => r.subject },
      { header: c.summary, width: 70, value: (r) => r.summary, kind: "wrap" },
      { header: c.contacts, width: 26, value: (r) => r.contacts.join(", ") },
      { header: c.loggedBy, width: 20, value: (r) => meta.userName(r.owner_id) },
    ], data.interactions);
    counts.push([h.sheets.interactions, data.interactions.length]);
  }

  if (data.salesCases) {
    sheet<HistorySalesCase>(h.sheets.salesCases, [
      { header: c.customer, width: 30, value: (r) => cname(r.organization_id) },
      { header: c.title, width: 30, value: (r) => r.title },
      { header: c.stage, width: 14, value: (r) => l.salesStage[r.stage] ?? r.stage },
      { header: c.outcome, width: 12, value: (r) => (r.outcome ? l.salesOutcome[r.outcome] : null) },
      { header: c.amount, width: 14, value: (r) => (r.amount === null ? null : Number(r.amount)), kind: "amount" },
      { header: c.finalAmount, width: 14, value: (r) => (r.final_amount === null ? null : Number(r.final_amount)), kind: "amount" },
      { header: c.currency, width: 8, value: (r) => r.currency },
      { header: c.quoteDate, width: 12, value: (r) => day(r.quote_date), kind: "date" },
      { header: c.expectedClose, width: 12, value: (r) => day(r.expected_close_date), kind: "date" },
      { header: c.closed, width: 12, value: (r) => day(r.closed_on), kind: "date" },
      { header: c.reason, width: 30, value: (r) => r.outcome_reason, kind: "wrap" },
      { header: c.owner, width: 20, value: (r) => meta.userName(r.owner_id) },
      { header: c.created, width: 12, value: (r) => day(r.created_at), kind: "date" },
    ], data.salesCases);
    counts.push([h.sheets.salesCases, data.salesCases.length]);
  }

  if (data.tasks) {
    sheet<HistoryTask>(h.sheets.tasks, [
      { header: c.customer, width: 30, value: (r) => cname(r.organization_id) },
      { header: c.date, width: 12, value: (r) => day(r.date), kind: "date" },
      { header: c.what, width: 18, value: (r) => (r.kind === "visit" ? h.plannedVisit : h.reminder(r.type ? l.taskType[r.type] : "")) },
      { header: c.note, width: 50, value: (r) => r.note, kind: "wrap" },
      { header: c.owner, width: 20, value: (r) => meta.userName(r.owner_id) },
      { header: c.status, width: 14, value: (r) => (r.kind === "visit" ? (r.visitStatus ? l.plannedVisitStatus[r.visitStatus] : "") : r.done ? h.done : h.open) },
    ], data.tasks);
    counts.push([h.sheets.tasks, data.tasks.length]);
  }

  if (data.audit) {
    const rows = flattenAudit(m, data.audit, { user: meta.userName, customer: cname, competitor: meta.competitorName });
    sheet<AuditRow>(h.sheets.audit, [
      { header: c.time, width: 17, value: (r) => r.at, kind: "datetime" },
      { header: c.user, width: 20, value: (r) => r.user },
      { header: c.customer, width: 30, value: (r) => r.customer },
      { header: c.what, width: 16, value: (r) => r.what },
      { header: c.action, width: 18, value: (r) => r.action },
      { header: c.field, width: 22, value: (r) => r.field },
      { header: c.oldValue, width: 40, value: (r) => r.oldValue, kind: "wrap" },
      { header: c.newValue, width: 40, value: (r) => r.newValue, kind: "wrap" },
    ], rows);
    counts.push([t.auditRows, rows.length]);
  }

  info.columns = [{ width: 24 }, { width: 80 }];
  info.addRows([
    [t.exported, meta.exportedAt],
    [t.by, meta.exportedBy],
    [t.period, meta.periodText],
    [t.customers, data.customers.length],
    [t.filters, meta.filterText || t.none],
    ...counts,
    ...data.truncated.map((x) => [t.note, x]),
    [t.note, t.historyNote],
  ]);
  info.getColumn(1).font = { bold: true };
  info.getColumn(2).alignment = { wrapText: true, vertical: "top" };

  return Buffer.from(await wb.xlsx.writeBuffer());
}
