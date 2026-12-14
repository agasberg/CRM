/**
 * Fase 15: competitors from an Excel cell, and in "Ret flere på én gang".
 */
import { describe, expect, it } from "vitest";
import { da } from "@/i18n/da";
import { foldText, parseCompetitorText } from "@/domain/import/competitors";
import { autoMap } from "@/domain/import/fields";
import { buildRow, type ImportOptions, type SheetSettings } from "@/domain/import/rows";
import { bulkEditSchema, parseCompetitorChange } from "@/domain/organizations/bulk-edit";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const C = "33333333-3333-4333-8333-333333333333";
const list = [
  { id: A, name: "Nordisk Trælast" },
  { id: B, name: "Skov & Savværk" },
  { id: C, name: "Nordisk Trælast Syd" },
];

describe("reading competitors from a cell", () => {
  const read = (cell: string) => parseCompetitorText(cell, list);

  it("finds names regardless of case, accents and separators, in the cell's order", () => {
    expect(read("skov & savværk og NORDISK TRÆLAST")).toEqual({ competitor_status: "known", competitor_ids: [B, A], own_production: false, unknown: [] });
    expect(read("Nordisk Trælast Syd; Skov & Savværk")).toMatchObject({ competitor_ids: [C, B] });
    expect(foldText("Mölle É  Å")).toBe("molle e å");
  });
  it("understands own production, don't know and sole supplier", () => {
    expect(read("Egen produktion + Nordisk Trælast")).toMatchObject({ competitor_status: "known", competitor_ids: [A], own_production: true });
    expect(read("Own production")).toMatchObject({ competitor_status: "known", own_production: true });
    expect(read("In-house production")).toMatchObject({ competitor_status: "known", own_production: true, unknown: [] });
    expect(read("Ved ikke")).toMatchObject({ competitor_status: "unknown", competitor_ids: [] });
    expect(read("?")).toMatchObject({ competitor_status: "unknown" });
    expect(read("Ingen – kun os")).toMatchObject({ competitor_status: "sole_supplier" });
    expect(read("")).toEqual({ competitor_status: null, competitor_ids: [], own_production: false, unknown: [] });
  });
  it("reports what it does not recognise, and names win over the other answers", () => {
    expect(read("Egen produktion + én tysk leverandør (ca. 70 %)")).toMatchObject({ own_production: true, unknown: ["én tysk leverandør (ca. 70 %)"] });
    expect(read("Mölle AB")).toEqual({ competitor_status: null, competitor_ids: [], own_production: false, unknown: ["Mölle AB"] });
    expect(read("Nordisk Trælast, ved ikke hvor meget")).toMatchObject({ competitor_status: "known", competitor_ids: [A] });
  });
});

describe("import of a competitor column", () => {
  const users = [{ id: A, full_name: "Peter Hansen" }];
  const sheet: SheetSettings = { name: "Danmark", market: "Danmark", currency: "DKK", defaultCountry: "DK" };
  const options: ImportOptions = { status: "active", lastContactType: "physical_visit", defaultClass: "C", defaultAccountManagerId: A };
  const headers = ["Navn", "Own Production / Suppliers", "Bemærkning om leverandører"];
  const mapping = autoMap(headers);
  const row = (cells: string[]) => buildRow(cells, mapping, sheet, options, users, { index: 0, excelRow: 2 }, da, list);

  it("maps the supplier column to competitors and a note column to the note", () => {
    expect(mapping).toEqual(["name", "competitors", "current_suppliers"]);
  });
  it("sets the competitors and keeps the text as the note", () => {
    const r = row(["Fjordlys A/S", "Egen produktion + Skov & Savværk", "Ca. 30 %"]);
    expect(r.warnings).toEqual([]);
    expect(r.values).toMatchObject({
      competitor_status: "known", competitor_ids: [B], own_production: true, main_competitor_id: null,
      current_suppliers: "Egen produktion + Skov & Savværk\nCa. 30 %",
    });
  });
  it("warns about names that are not on the list", () => {
    const r = row(["Bois SA", "Mölle AB", ""]);
    expect(r.values).toMatchObject({ competitor_status: null, competitor_ids: [], current_suppliers: "Mölle AB" });
    expect(r.warnings).toEqual(["Ikke genkendt som konkurrent: Mölle AB. Teksten er gemt i bemærkningen om leverandører."]);
  });
});

describe("competitors in Ret flere på én gang", () => {
  const schema = bulkEditSchema(da.customers.bulk.errors);
  const base = { account_manager_id: "", customer_class: "", status: "", market: "" };

  it("reads the choice", () => {
    expect(parseCompetitorChange(`add:${A}`)).toEqual({ action: "add", competitor: A });
    expect(parseCompetitorChange(`remove:${B}`)).toEqual({ action: "remove", competitor: B });
    expect(parseCompetitorChange("sole_supplier")).toEqual({ action: "sole_supplier", competitor: null });
    expect(parseCompetitorChange("")).toBeNull();
  });
  it("counts as a change on its own, and can be combined with the other fields", () => {
    expect(schema.parse({ ...base, competitor: "own" })).toEqual({ fields: {}, competitor: { action: "own", competitor: null } });
    expect(schema.parse({ ...base, customer_class: "B", competitor: `add:${A}` })).toEqual({
      fields: { customer_class: "B" },
      competitor: { action: "add", competitor: A },
    });
    expect(schema.safeParse(base).success).toBe(false);
  });
  it("refuses anything else", () => {
    expect(schema.safeParse({ ...base, competitor: "add:not-an-id" }).success).toBe(false);
    expect(schema.safeParse({ ...base, competitor: "drop" }).success).toBe(false);
  });
});
