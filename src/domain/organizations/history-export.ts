/**
 * Excel export of customer history (admin): interactions, sales cases,
 * reminders and planned visits, and the change log with old and new values.
 * One sheet per subject, plus "Om udtrækket" with the period and filters.
 * Pure functions: the data is fetched in src/lib/data/history-export.ts.
 */
import {
  interactionTypeLabel, plannedVisitStatusLabel, salesOutcomeLabel, salesStageLabel, taskTypeLabel,
} from "@/i18n/da";
import { addDaysIso } from "@/lib/format";
import type { Database } from "@/lib/supabase/database.types";

type Enums = Database["public"]["Enums"];

// ---- Options: period and what to include ---------------------------------------------------

export const historyParts = {
  interaktioner: "Interaktioner (besøg, opkald, mails, noter)",
  salg: "Salgssager",
  opgaver: "Påmindelser og planlagte besøg",
  log: "Ændringslog med gammel og ny værdi",
} as const;
export type HistoryPart = keyof typeof historyParts;

export const historyPeriods = {
  "12m": "Seneste 12 måneder",
  "36m": "Seneste 3 år",
  aar: "I år",
  alt: "Alt",
  egen: "Vælg datoer",
} as const;
export type HistoryPeriod = keyof typeof historyPeriods;

export type HistoryOptions = { from: string; to: string; periodText: string; parts: HistoryPart[] };

const isoDate = /^\d{4}-\d{2}-\d{2}$/;

/** Read period and parts from the URL. `today` is the Danish date (YYYY-MM-DD). */
export function parseHistoryOptions(sp: URLSearchParams, today: string): HistoryOptions | { error: string } {
  const parts = sp.getAll("med").filter((p): p is HistoryPart => p in historyParts);
  if (parts.length === 0) return { error: "Vælg mindst én ting, der skal med." };
  const period = (sp.get("periode") ?? "12m") as HistoryPeriod;
  const dd = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`;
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
      if (!isoDate.test(f) || !isoDate.test(t)) return { error: "Vælg både en fra- og en til-dato." };
      if (f > t) return { error: "Fra-datoen skal ligge før til-datoen." };
      from = f; to = t; break;
    }
    default: return { error: "Ukendt periode." };
  }
  const periodText = period === "alt" ? "Alt" : `${dd(from)} – ${dd(to)}`;
  return { from, to, periodText, parts };
}

// ---- Change log: one row per changed field ---------------------------------------------------

export type AuditEntry = {
  occurred_at: string; user_id: string | null; action: string; table_name: string;
  record_id: string | null; organization_id: string | null; changes: unknown;
};

export const auditTableLabel: Record<string, string> = {
  organizations: "Kunde", contacts: "Kontaktperson", interactions: "Interaktion", planned_visits: "Planlagt besøg",
  sales_cases: "Salgssag", documents: "Dokument", tasks: "Påmindelse",
};
export const auditActionLabel: Record<string, string> = {
  insert: "Oprettet", update: "Ændret", soft_delete: "Slettet (papirkurv)", restore: "Gendannet", hard_delete: "Slettet endeligt",
  export: "Eksporteret", anonymize: "Anonymiseret", import_rollback: "Import rullet tilbage",
};

/** Danish names for the fields people change most. Other fields keep their technical name. */
export const auditFieldLabel: Record<string, string> = {
  name: "Navn", customer_number: "Kundenummer", bc_customer_no: "BC-kundenummer", registration_number: "CVR / reg.nr.",
  customer_class: "Kundeklasse", status: "Status", account_manager_id: "Kundeansvarlig", parent_organization_id: "Moderselskab",
  street: "Adresse", postal_code: "Postnr.", city: "By", country: "Land", market: "Marked / region", industry: "Branche",
  main_phone: "Hovedtelefon", general_email: "Generel e-mail", website: "Website", key_info: "Vigtig info og aftaler",
  visit_policy: "Faste besøg", visit_exemption_reason: "Grund til ingen faste besøg", annual_potential_amount: "Årligt potentiale",
  annual_potential_currency: "Valuta (potentiale)", annual_potential_m3: "Potentiale m³", lead_source: "Kilde", wood_species: "Træsorter",
  full_name: "Navn", title: "Titel", department: "Afdeling", email: "E-mail", phone: "Telefon", mobile: "Mobil", notes: "Noter",
  is_primary: "Primær kontakt", has_left: "Stoppet", buying_role: "Rolle i købet",
  type: "Type", occurred_on: "Dato", subject: "Emne", summary: "Referat", owner_id: "Ansvarlig",
  planned_on: "Planlagt dato", responsible_id: "Ansvarlig", note: "Note", due_on: "Dato", due_time: "Tidspunkt", completed_at: "Udført",
  stage: "Fase", outcome: "Udfald", outcome_reason: "Begrundelse", amount: "Beløb", final_amount: "Endeligt beløb", currency: "Valuta",
  quote_date: "Tilbudsdato", expected_close_date: "Forventet lukket", closed_on: "Lukket", contact_id: "Kontaktperson",
  file_name: "Filnavn", category: "Kategori", deleted_at: "Slettet",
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

export type AuditRow = { at: Date; user: string; customer: string; what: string; action: string; field: string; oldValue: string; newValue: string };

export function flattenAudit(
  entries: AuditEntry[],
  names: { user: (id: string | null) => string; customer: (id: string | null) => string },
): AuditRow[] {
  const ids = new Set(["account_manager_id", "owner_id", "responsible_id", "completed_by", "created_by", "updated_by", "deleted_by"]);
  const show = (field: string, v: unknown): string => {
    if (v === null || v === undefined || v === "") return "";
    if (ids.has(field) && typeof v === "string") return names.user(v);
    if (field === "parent_organization_id" && typeof v === "string") return names.customer(v);
    if (typeof v === "boolean") return v ? "Ja" : "Nej";
    if (Array.isArray(v)) return v.join(", ");
    if (typeof v === "object") return JSON.stringify(v);
    return String(v).slice(0, 2000);
  };
  const out: AuditRow[] = [];
  for (const e of entries) {
    const base = {
      at: danishWallClock(e.occurred_at), user: names.user(e.user_id), customer: names.customer(e.organization_id),
      what: auditTableLabel[e.table_name] ?? e.table_name, action: auditActionLabel[e.action] ?? e.action,
    };
    const c = (e.changes && typeof e.changes === "object" ? e.changes : {}) as Record<string, unknown>;
    if ("redacted" in c) { out.push({ ...base, field: "", oldValue: "", newValue: "Persondata fjernet" }); continue; }
    if (e.action === "insert") { out.push({ ...base, field: "", oldValue: "", newValue: describe(c) }); continue; }
    if (e.action === "hard_delete") { out.push({ ...base, field: "", oldValue: describe(c), newValue: "" }); continue; }
    const fields = Object.entries(c).filter(([k]) => !["created_by", "updated_by", "deleted_by", "updated_at"].includes(k));
    if (fields.length === 0) { out.push({ ...base, field: "", oldValue: "", newValue: "" }); continue; }
    for (const [k, v] of fields) {
      const pair = (v && typeof v === "object" && "old" in v && "new" in v ? v : { old: null, new: v }) as { old: unknown; new: unknown };
      out.push({ ...base, field: auditFieldLabel[k] ?? k, oldValue: show(k, pair.old), newValue: show(k, pair.new) });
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

export type HistoryMeta = { exportedAt: string; exportedBy: string; periodText: string; filterText: string; userName: (id: string | null) => string };

const day = (v: string | null) => (v ? new Date(`${v.slice(0, 10)}T00:00:00Z`) : null);

type Col<R> = { header: string; width: number; value: (r: R) => string | number | Date | null; kind?: "date" | "datetime" | "amount" | "wrap" };

export async function buildHistoryWorkbook(data: HistoryData, meta: HistoryMeta): Promise<Buffer> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = "CRM";
  const byId = new Map(data.customers.map((c) => [c.id, c]));
  const cname = (id: string | null) => (id ? byId.get(id)?.name ?? "Ukendt kunde" : "");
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
  const info = wb.addWorksheet("Om udtrækket");

  if (data.interactions) {
    sheet<HistoryInteraction>("Interaktioner", [
      { header: "Kunde", width: 30, value: (r) => cname(r.organization_id) },
      { header: "BC-kundenummer", width: 12, value: (r) => bc(r.organization_id) },
      { header: "Dato", width: 12, value: (r) => day(r.occurred_on), kind: "date" },
      { header: "Type", width: 14, value: (r) => interactionTypeLabel[r.type] ?? r.type },
      { header: "Emne", width: 30, value: (r) => r.subject },
      { header: "Referat", width: 70, value: (r) => r.summary, kind: "wrap" },
      { header: "Kontaktpersoner", width: 26, value: (r) => r.contacts.join(", ") },
      { header: "Logget af", width: 20, value: (r) => meta.userName(r.owner_id) },
    ], data.interactions);
    counts.push(["Interaktioner", data.interactions.length]);
  }

  if (data.salesCases) {
    sheet<HistorySalesCase>("Salgssager", [
      { header: "Kunde", width: 30, value: (r) => cname(r.organization_id) },
      { header: "Titel", width: 30, value: (r) => r.title },
      { header: "Fase", width: 14, value: (r) => salesStageLabel[r.stage] ?? r.stage },
      { header: "Udfald", width: 12, value: (r) => (r.outcome ? salesOutcomeLabel[r.outcome] : null) },
      { header: "Beløb", width: 14, value: (r) => (r.amount === null ? null : Number(r.amount)), kind: "amount" },
      { header: "Endeligt beløb", width: 14, value: (r) => (r.final_amount === null ? null : Number(r.final_amount)), kind: "amount" },
      { header: "Valuta", width: 8, value: (r) => r.currency },
      { header: "Tilbudsdato", width: 12, value: (r) => day(r.quote_date), kind: "date" },
      { header: "Forventet lukket", width: 12, value: (r) => day(r.expected_close_date), kind: "date" },
      { header: "Lukket", width: 12, value: (r) => day(r.closed_on), kind: "date" },
      { header: "Begrundelse", width: 30, value: (r) => r.outcome_reason, kind: "wrap" },
      { header: "Ansvarlig", width: 20, value: (r) => meta.userName(r.owner_id) },
      { header: "Oprettet", width: 12, value: (r) => day(r.created_at), kind: "date" },
    ], data.salesCases);
    counts.push(["Salgssager", data.salesCases.length]);
  }

  if (data.tasks) {
    sheet<HistoryTask>("Påmindelser og besøg", [
      { header: "Kunde", width: 30, value: (r) => cname(r.organization_id) },
      { header: "Dato", width: 12, value: (r) => day(r.date), kind: "date" },
      { header: "Hvad", width: 18, value: (r) => (r.kind === "visit" ? "Planlagt besøg" : `Påmindelse: ${r.type ? taskTypeLabel[r.type] : ""}`) },
      { header: "Note", width: 50, value: (r) => r.note, kind: "wrap" },
      { header: "Ansvarlig", width: 20, value: (r) => meta.userName(r.owner_id) },
      { header: "Status", width: 14, value: (r) => (r.kind === "visit" ? (r.visitStatus ? plannedVisitStatusLabel[r.visitStatus] : "") : r.done ? "Udført" : "Åben") },
    ], data.tasks);
    counts.push(["Påmindelser og besøg", data.tasks.length]);
  }

  if (data.audit) {
    const rows = flattenAudit(data.audit, { user: meta.userName, customer: cname });
    sheet<AuditRow>("Ændringslog", [
      { header: "Tidspunkt", width: 17, value: (r) => r.at, kind: "datetime" },
      { header: "Bruger", width: 20, value: (r) => r.user },
      { header: "Kunde", width: 30, value: (r) => r.customer },
      { header: "Hvad", width: 16, value: (r) => r.what },
      { header: "Handling", width: 18, value: (r) => r.action },
      { header: "Felt", width: 22, value: (r) => r.field },
      { header: "Gammel værdi", width: 40, value: (r) => r.oldValue, kind: "wrap" },
      { header: "Ny værdi", width: 40, value: (r) => r.newValue, kind: "wrap" },
    ], rows);
    counts.push(["Ændringer (rækker)", rows.length]);
  }

  info.columns = [{ width: 24 }, { width: 80 }];
  info.addRows([
    ["Eksporteret", meta.exportedAt],
    ["Af", meta.exportedBy],
    ["Periode", meta.periodText],
    ["Kunder", data.customers.length],
    ["Filtre", meta.filterText || "Ingen"],
    ...counts,
    ...data.truncated.map((t) => ["Bemærk", t]),
    ["Bemærk", "Tidspunkter er dansk tid. Beløb er i den valuta, der står ved siden af, og er ikke omregnet. Slettede poster er ikke med, men deres sletning står i ændringsloggen."],
  ]);
  info.getColumn(1).font = { bold: true };
  info.getColumn(2).alignment = { wrapText: true, vertical: "top" };

  return Buffer.from(await wb.xlsx.writeBuffer());
}
