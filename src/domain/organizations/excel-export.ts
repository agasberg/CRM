/**
 * Excel export of the customer list ("Eksportér til Excel" on /kunder).
 * One row per customer, headings in the user's language, real numbers and dates (so Excel can sum and sort).
 * Text is always written as text, never as a formula.
 */
import type { VisitState } from "@/i18n/da/labels";
import { countryName, type Messages } from "@/i18n/messages";
import type { Database } from "@/lib/supabase/database.types";
import { competitorValues, competitorWords, describeCompetitors, type CompetitorName } from "./competitors";

type Overview = Database["public"]["Views"]["organization_overview"]["Row"];

export const exportColumns = [
  "name", "customer_number", "bc_customer_no", "parent_name", "registration_number", "customer_class", "status", "account_manager_name",
  "street", "postal_code", "city", "country", "market", "industry", "main_phone", "general_email", "website",
  "last_physical_visit_on", "next_visit_on", "visit_state", "planned_after_due", "last_contact_on",
  "open_opportunity_count", "annual_potential_amount", "annual_potential_currency", "annual_potential_m3",
  "sales_12m_amount", "sales_24m_amount", "sales_36m_amount", "sales_currency", "sales_12m_volume_m3", "sales_as_of",
  "competitor_status", "competitor_ids", "main_competitor_id", "own_production", "current_suppliers",
] as const satisfies readonly (keyof Overview)[];

export type ExportRow = Pick<Overview, (typeof exportColumns)[number]>;

type Col = { key: (typeof exportColumns)[number]; width: number; value: (r: ExportRow) => string | number | Date | null; kind?: "date" | "number" | "amount" };

const date = (v: string | null) => (v ? new Date(`${v}T00:00:00Z`) : null);
const num = (v: number | string | null) => (v === null || v === "" ? null : Number(v));

const columns = (m: Messages, competitors: CompetitorName[]): Col[] => [
  { key: "name", width: 34, value: (r) => r.name },
  { key: "customer_number", width: 14, value: (r) => r.customer_number },
  { key: "bc_customer_no", width: 14, value: (r) => r.bc_customer_no },
  { key: "parent_name", width: 28, value: (r) => r.parent_name },
  { key: "registration_number", width: 14, value: (r) => r.registration_number },
  { key: "customer_class", width: 8, value: (r) => (r.customer_class ? m.labels.customerClass[r.customer_class] : null) },
  { key: "status", width: 12, value: (r) => (r.status ? m.labels.organizationStatus[r.status] : null) },
  { key: "account_manager_name", width: 20, value: (r) => r.account_manager_name },
  { key: "street", width: 26, value: (r) => r.street },
  { key: "postal_code", width: 9, value: (r) => r.postal_code },
  { key: "city", width: 16, value: (r) => r.city },
  { key: "country", width: 12, value: (r) => (r.country ? countryName(m, r.country) : null) },
  { key: "market", width: 16, value: (r) => r.market },
  { key: "industry", width: 18, value: (r) => (r.industry ? m.labels.industry[r.industry] : null) },
  { key: "main_phone", width: 16, value: (r) => r.main_phone },
  { key: "general_email", width: 26, value: (r) => r.general_email },
  { key: "website", width: 24, value: (r) => r.website },
  { key: "last_physical_visit_on", width: 14, value: (r) => date(r.last_physical_visit_on), kind: "date" },
  { key: "next_visit_on", width: 14, value: (r) => date(r.next_visit_on), kind: "date" },
  { key: "visit_state", width: 16, value: (r) => (r.visit_state ? m.labels.visitState[r.visit_state as VisitState] ?? r.visit_state : null) },
  { key: "planned_after_due", width: 10, value: (r) => (r.planned_after_due ? m.common.yes : null) },
  { key: "last_contact_on", width: 14, value: (r) => date(r.last_contact_on), kind: "date" },
  { key: "open_opportunity_count", width: 10, value: (r) => r.open_opportunity_count ?? 0, kind: "number" },
  { key: "annual_potential_amount", width: 14, value: (r) => num(r.annual_potential_amount), kind: "amount" },
  { key: "annual_potential_currency", width: 9, value: (r) => r.annual_potential_currency },
  { key: "annual_potential_m3", width: 12, value: (r) => num(r.annual_potential_m3), kind: "number" },
  { key: "sales_12m_amount", width: 14, value: (r) => num(r.sales_12m_amount), kind: "amount" },
  { key: "sales_24m_amount", width: 14, value: (r) => num(r.sales_24m_amount), kind: "amount" },
  { key: "sales_36m_amount", width: 14, value: (r) => num(r.sales_36m_amount), kind: "amount" },
  { key: "sales_currency", width: 9, value: (r) => r.sales_currency },
  { key: "sales_12m_volume_m3", width: 12, value: (r) => num(r.sales_12m_volume_m3), kind: "number" },
  { key: "sales_as_of", width: 12, value: (r) => date(r.sales_as_of), kind: "date" },
  { key: "competitor_ids", width: 34, value: (r) => describeCompetitors(competitorValues(r), competitors, competitorWords(m)) },
  { key: "current_suppliers", width: 40, value: (r) => r.current_suppliers },
];

/** The column headings in the chosen language. */
export const exportHeaders = (m: Messages) => columns(m, []).map((c) => m.excel.customerColumns[c.key as keyof Messages["excel"]["customerColumns"]]);

/** Build the .xlsx file. `filterText` (e.g. "Klasse A · Søgning: fyr") is written on a second sheet. */
export async function buildCustomerWorkbook(
  m: Messages,
  rows: ExportRow[],
  filterText: string,
  exportedAt: string,
  competitors: CompetitorName[] = [],
): Promise<Buffer> {
  const cols = columns(m, competitors);
  const t = m.excel.info;
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = "CRM";
  const ws = wb.addWorksheet(m.excel.customerSheet, { views: [{ state: "frozen", ySplit: 1, xSplit: 1 }] });
  ws.columns = cols.map((c) => ({
    header: m.excel.customerColumns[c.key as keyof Messages["excel"]["customerColumns"]],
    width: c.width,
    style: c.kind === "date" ? { numFmt: "dd-mm-yyyy" } : c.kind === "amount" ? { numFmt: "#,##0" } : c.kind === "number" ? { numFmt: "#,##0.##" } : {},
  }));
  for (const r of rows) ws.addRow(cols.map((c) => c.value(r)));
  const header = ws.getRow(1);
  header.font = { bold: true, color: { argb: "FFFFFFFF" } };
  header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF002B53" } };
  header.alignment = { vertical: "middle", wrapText: true };
  header.height = 32;
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };

  const info = wb.addWorksheet(t.sheet);
  info.columns = [{ width: 22 }, { width: 70 }];
  info.addRows([
    [t.exported, exportedAt],
    [t.count, rows.length],
    [t.filters, filterText || t.noFilters],
    [t.note, t.amountsNote],
  ]);
  info.getColumn(1).font = { bold: true };

  return Buffer.from(await wb.xlsx.writeBuffer());
}
