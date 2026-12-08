import ExcelJS from "exceljs";
import { da } from "@/i18n/da";
import { describe, expect, it } from "vitest";
import {
  buildHistoryWorkbook, danishWallClock, flattenAudit, parseHistoryOptions, type HistoryData,
} from "@/domain/organizations/history-export";

const sp = (q: string) => new URLSearchParams(q);
const today = "2026-12-08";

describe("history export: period and contents", () => {
  it("defaults to the last 12 months and keeps the chosen parts", () => {
    const o = parseHistoryOptions(da, "da", sp("med=interaktioner&med=log"), today);
    expect(o).toEqual({ from: "2025-12-08", to: today, periodText: "08.12.2025 – 08.12.2026", parts: ["interaktioner", "log"] });
  });
  it("this year, everything and own dates", () => {
    expect(parseHistoryOptions(da, "da", sp("periode=aar&med=salg"), today)).toMatchObject({ from: "2026-01-01", to: today });
    expect(parseHistoryOptions(da, "da", sp("periode=alt&med=salg"), today)).toMatchObject({ from: "2000-01-01", periodText: "Alt" });
    expect(parseHistoryOptions(da, "da", sp("periode=egen&fra=2026-03-01&til=2026-03-31&med=salg"), today))
      .toMatchObject({ from: "2026-03-01", to: "2026-03-31", periodText: "01.03.2026 – 31.03.2026" });
  });
  it("refuses missing parts, missing or reversed dates and unknown values", () => {
    expect(parseHistoryOptions(da, "da", sp(""), today)).toEqual({ error: "Vælg mindst én ting, der skal med." });
    expect(parseHistoryOptions(da, "da", sp("med=hack"), today)).toHaveProperty("error");
    expect(parseHistoryOptions(da, "da", sp("periode=egen&fra=2026-03-01&med=log"), today)).toEqual({ error: "Vælg både en fra- og en til-dato." });
    expect(parseHistoryOptions(da, "da", sp("periode=egen&fra=2026-04-01&til=2026-03-01&med=log"), today)).toEqual({ error: "Fra-datoen skal ligge før til-datoen." });
    expect(parseHistoryOptions(da, "da", sp("periode=x&med=log"), today)).toEqual({ error: "Ukendt periode." });
  });
});

describe("history export: change log rows", () => {
  const names = { user: (id: string | null) => (id === "u1" ? "Anna" : id === "u2" ? "Bo" : "System"), customer: (id: string | null) => (id === "o1" ? "Fyr A/S" : "Moder A/S") };
  it("one row per changed field, with Danish field names and user names instead of ids", () => {
    const rows = flattenAudit(da, [
      { occurred_at: "2026-06-01T12:05:00Z", user_id: "u1", action: "update", table_name: "organizations", record_id: "o1", organization_id: "o1",
        changes: { customer_class: { old: "B", new: "A" }, account_manager_id: { old: "u1", new: "u2" }, updated_by: { old: null, new: "u1" } } },
    ], names);
    expect(rows.map((r) => [r.what, r.action, r.field, r.oldValue, r.newValue])).toEqual([
      ["Kunde", "Ændret", "Kundeklasse", "B", "A"],
      ["Kunde", "Ændret", "Kundeansvarlig", "Anna", "Bo"],
    ]);
    expect(rows[0].customer).toBe("Fyr A/S");
    expect(rows[0].user).toBe("Anna");
  });
  it("inserts and deletes are one row describing the record; anonymised data stays hidden", () => {
    const rows = flattenAudit(da, [
      { occurred_at: "2026-06-01T12:00:00Z", user_id: "u1", action: "insert", table_name: "interactions", record_id: "i1", organization_id: "o1", changes: { subject: "Besøg på fabrikken", type: "physical_visit" } },
      { occurred_at: "2026-06-02T12:00:00Z", user_id: "u1", action: "hard_delete", table_name: "contacts", record_id: "c1", organization_id: "o1", changes: { full_name: "Ole" } },
      { occurred_at: "2026-06-03T12:00:00Z", user_id: null, action: "update", table_name: "contacts", record_id: "c2", organization_id: "o1", changes: { redacted: true } },
    ], names);
    expect(rows.map((r) => [r.what, r.action, r.oldValue, r.newValue])).toEqual([
      ["Interaktion", "Oprettet", "", "Besøg på fabrikken"],
      ["Kontaktperson", "Slettet endeligt", "Ole", ""],
      ["Kontaktperson", "Ændret", "", "Persondata fjernet"],
    ]);
    expect(rows[2].user).toBe("System");
  });
  it("writes Danish wall-clock time, also in summer", () => {
    expect(danishWallClock("2026-06-01T12:05:00Z").toISOString()).toBe("2026-06-01T14:05:00.000Z");
    expect(danishWallClock("2026-12-01T12:05:00Z").toISOString()).toBe("2026-12-01T13:05:00.000Z");
  });
});

describe("history export: workbook", () => {
  it("has the info sheet first and only the chosen sheets, with text never as formulas", async () => {
    const data: HistoryData = {
      customers: [{ id: "o1", name: "Fyr A/S", bc_customer_no: "10023" }],
      interactions: [{ organization_id: "o1", occurred_on: "2026-05-04", type: "physical_visit", subject: "=1+1", summary: "Gennemgang", owner_id: "u1", contacts: ["Ole", "Mia"] }],
      salesCases: null,
      tasks: [{ organization_id: "o1", date: "2026-05-10", kind: "visit", type: null, note: null, owner_id: "u1", done: false, visitStatus: "planned" }],
      audit: [],
      truncated: ["Ændringslog: kun de første 20.000 rækker er med."],
    };
    const buf = await buildHistoryWorkbook(da, data, { exportedAt: "08.12.2026 10:00", exportedBy: "Anna", periodText: "Alt", filterText: "Klasse A", userName: () => "Anna" });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
    expect(wb.worksheets.map((w) => w.name)).toEqual(["Om udtrækket", "Interaktioner", "Påmindelser og besøg", "Ændringslog"]);
    const inter = wb.getWorksheet("Interaktioner")!;
    expect(inter.getRow(2).values).toEqual([undefined, "Fyr A/S", "10023", new Date("2026-05-04T00:00:00Z"), "Fysisk besøg", "=1+1", "Gennemgang", "Ole, Mia", "Anna"]);
    expect(inter.getCell("E2").type).toBe(ExcelJS.ValueType.String);
    const info = wb.getWorksheet("Om udtrækket")!;
    const text = info.getSheetValues().flat().join(" ");
    expect(text).toContain("Klasse A");
    expect(text).toContain("kun de første 20.000");
  });
});
