/**
 * Excel export of the customer list ("Eksportér til Excel" on /kunder).
 * One row per customer, Danish headings, real numbers and dates (so Excel can sum and sort).
 * Text is always written as text, never as a formula.
 */
import { countryName, customerClassLabel, industryLabel, organizationStatusLabel, visitStateLabel, type VisitState } from "@/i18n/da";
import type { Database } from "@/lib/supabase/database.types";

type Overview = Database["public"]["Views"]["organization_overview"]["Row"];

export const exportColumns = [
  "name", "customer_number", "bc_customer_no", "parent_name", "registration_number", "customer_class", "status", "account_manager_name",
  "street", "postal_code", "city", "country", "market", "industry", "main_phone", "general_email", "website",
  "last_physical_visit_on", "next_visit_on", "visit_state", "planned_after_due", "last_contact_on",
  "open_opportunity_count", "annual_potential_amount", "annual_potential_currency", "annual_potential_m3",
  "sales_12m_amount", "sales_24m_amount", "sales_36m_amount", "sales_currency", "sales_12m_volume_m3", "sales_as_of",
] as const satisfies readonly (keyof Overview)[];

export type ExportRow = Pick<Overview, (typeof exportColumns)[number]>;

type Col = { header: string; width: number; value: (r: ExportRow) => string | number | Date | null; kind?: "date" | "number" | "amount" };

const date = (v: string | null) => (v ? new Date(`${v}T00:00:00Z`) : null);
const num = (v: number | string | null) => (v === null || v === "" ? null : Number(v));

const columns: Col[] = [
  { header: "Navn", width: 34, value: (r) => r.name },
  { header: "Kundenummer", width: 14, value: (r) => r.customer_number },
  { header: "BC-kundenummer", width: 14, value: (r) => r.bc_customer_no },
  { header: "Moderselskab", width: 28, value: (r) => r.parent_name },
  { header: "CVR / reg.nr.", width: 14, value: (r) => r.registration_number },
  { header: "Klasse", width: 8, value: (r) => (r.customer_class ? customerClassLabel[r.customer_class] : null) },
  { header: "Status", width: 12, value: (r) => (r.status ? organizationStatusLabel[r.status] : null) },
  { header: "Kundeansvarlig", width: 20, value: (r) => r.account_manager_name },
  { header: "Adresse", width: 26, value: (r) => r.street },
  { header: "Postnr.", width: 9, value: (r) => r.postal_code },
  { header: "By", width: 16, value: (r) => r.city },
  { header: "Land", width: 12, value: (r) => (r.country ? countryName(r.country) : null) },
  { header: "Marked / region", width: 16, value: (r) => r.market },
  { header: "Branche", width: 18, value: (r) => (r.industry ? industryLabel[r.industry] : null) },
  { header: "Hovedtelefon", width: 16, value: (r) => r.main_phone },
  { header: "Generel e-mail", width: 26, value: (r) => r.general_email },
  { header: "Website", width: 24, value: (r) => r.website },
  { header: "Sidste fysiske besøg", width: 14, value: (r) => date(r.last_physical_visit_on), kind: "date" },
  { header: "Næste besøg", width: 14, value: (r) => date(r.next_visit_on), kind: "date" },
  { header: "Besøgsstatus", width: 16, value: (r) => (r.visit_state ? visitStateLabel[r.visit_state as VisitState] ?? r.visit_state : null) },
  { header: "Planlagt for sent", width: 10, value: (r) => (r.planned_after_due ? "Ja" : null) },
  { header: "Seneste kontakt", width: 14, value: (r) => date(r.last_contact_on), kind: "date" },
  { header: "Åbne salgsmuligheder", width: 10, value: (r) => r.open_opportunity_count ?? 0, kind: "number" },
  { header: "Årligt potentiale", width: 14, value: (r) => num(r.annual_potential_amount), kind: "amount" },
  { header: "Valuta (potentiale)", width: 9, value: (r) => r.annual_potential_currency },
  { header: "Potentiale m³", width: 12, value: (r) => num(r.annual_potential_m3), kind: "number" },
  { header: "Salg 12 mdr.", width: 14, value: (r) => num(r.sales_12m_amount), kind: "amount" },
  { header: "Salg 24 mdr.", width: 14, value: (r) => num(r.sales_24m_amount), kind: "amount" },
  { header: "Salg 36 mdr.", width: 14, value: (r) => num(r.sales_36m_amount), kind: "amount" },
  { header: "Valuta (salg)", width: 9, value: (r) => r.sales_currency },
  { header: "Købt m³, 12 mdr.", width: 12, value: (r) => num(r.sales_12m_volume_m3), kind: "number" },
  { header: "Salgstal pr.", width: 12, value: (r) => date(r.sales_as_of), kind: "date" },
];

export const exportHeaders = columns.map((c) => c.header);

/** Build the .xlsx file. `filterText` (e.g. "Klasse A · Søgning: fyr") is written on a second sheet. */
export async function buildCustomerWorkbook(rows: ExportRow[], filterText: string, exportedAt: string): Promise<Buffer> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = "CRM";
  const ws = wb.addWorksheet("Kunder", { views: [{ state: "frozen", ySplit: 1, xSplit: 1 }] });
  ws.columns = columns.map((c) => ({
    header: c.header,
    width: c.width,
    style: c.kind === "date" ? { numFmt: "dd-mm-yyyy" } : c.kind === "amount" ? { numFmt: "#,##0" } : c.kind === "number" ? { numFmt: "#,##0.##" } : {},
  }));
  for (const r of rows) ws.addRow(columns.map((c) => c.value(r)));
  const header = ws.getRow(1);
  header.font = { bold: true, color: { argb: "FFFFFFFF" } };
  header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF002B53" } };
  header.alignment = { vertical: "middle", wrapText: true };
  header.height = 32;
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };

  const info = wb.addWorksheet("Om eksporten");
  info.columns = [{ width: 22 }, { width: 70 }];
  info.addRows([
    ["Eksporteret", exportedAt],
    ["Antal kunder", rows.length],
    ["Filtre", filterText || "Ingen (alle kunder)"],
    ["Bemærk", "Beløb er i den valuta, der står i kolonnen ved siden af. De er ikke omregnet."],
  ]);
  info.getColumn(1).font = { bold: true };

  return Buffer.from(await wb.xlsx.writeBuffer());
}
