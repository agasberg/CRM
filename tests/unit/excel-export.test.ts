import ExcelJS from "exceljs";
import { da } from "@/i18n/da";
import { describe, expect, it } from "vitest";
import { buildCustomerWorkbook, exportHeaders, type ExportRow } from "@/domain/organizations/excel-export";

const base = Object.fromEntries(
  ["customer_number", "registration_number", "street", "postal_code", "city", "market", "industry", "main_phone", "general_email",
    "website", "last_physical_visit_on", "next_visit_on", "last_contact_on", "annual_potential_amount", "annual_potential_m3",
    "sales_12m_amount", "sales_24m_amount", "sales_36m_amount", "sales_12m_volume_m3", "sales_as_of", "account_manager_name"].map((k) => [k, null]),
) as unknown as ExportRow;

describe("customer list Excel export", () => {
  it("writes Danish headings, real numbers and dates, and never formulas", async () => {
    const rows: ExportRow[] = [{
      ...base, name: "=HYPERLINK(\"x\")", customer_class: "A", status: "active", country: "NL", visit_state: "overdue",
      planned_after_due: true, open_opportunity_count: 2, annual_potential_amount: 900000, annual_potential_currency: "EUR",
      sales_12m_amount: 125000.5, sales_currency: "DKK", sales_12m_volume_m3: 310, next_visit_on: "2027-01-15",
    }];
    const buf = await buildCustomerWorkbook(da, rows, "Klasse A", "07.12.2026 14:00");
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
    const ws = wb.getWorksheet("Kunder")!;
    expect((ws.getRow(1).values as unknown[]).slice(1)).toEqual(exportHeaders(da));
    const cell = (h: string) => ws.getRow(2).getCell(exportHeaders(da).indexOf(h) + 1).value;
    expect(cell("Navn")).toBe("=HYPERLINK(\"x\")"); // stored as text
    expect(ws.getRow(2).getCell(1).formula).toBeUndefined();
    expect(cell("Klasse")).toBe("A");
    expect(cell("Status")).toBe("Aktiv");
    expect(cell("Besøgsstatus")).toBe("Forfalden");
    expect(cell("Planlagt for sent")).toBe("Ja");
    expect(cell("Salg 12 mdr.")).toBe(125000.5);
    expect(cell("Købt m³, 12 mdr.")).toBe(310);
    expect(cell("Næste besøg")).toEqual(new Date("2027-01-15T00:00:00Z"));
    expect(wb.getWorksheet("Om eksporten")!.getRow(3).getCell(2).value).toBe("Klasse A");
  });
});
