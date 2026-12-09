import { describe, expect, it } from "vitest";
import { competitorReport, type CompetitorReportRow } from "@/domain/reports/competitor-report";

const A = "00000000-0000-0000-0000-00000000000a";
const B = "00000000-0000-0000-0000-00000000000b";
const OLD = "00000000-0000-0000-0000-0000000000cc";
const GONE = "00000000-0000-0000-0000-0000000000dd";
const competitors = [
  { id: A, name: "Alfa", is_active: true },
  { id: B, name: "Beta", is_active: true },
  { id: OLD, name: "Gammel", is_active: false },
  { id: "00000000-0000-0000-0000-0000000000ee", name: "Ubrugt inaktiv", is_active: false },
];

function row(p: Partial<CompetitorReportRow>): CompetitorReportRow {
  return {
    account_manager_id: "u1",
    account_manager_name: "Sælger 1",
    customer_class: "A",
    market: "Danmark",
    competitor_status: null,
    competitor_ids: [],
    main_competitor_id: null,
    own_production: false,
    ...p,
  };
}

const texts = { noOwner: "Ingen ansvarlig", noMarket: "Intet marked" };

describe("competitorReport", () => {
  const rows = [
    row({ competitor_status: "known", competitor_ids: [A, B], main_competitor_id: A }),
    row({ competitor_status: "known", competitor_ids: [A], customer_class: "B", market: "Norge" }),
    row({ competitor_status: "known", competitor_ids: [OLD, GONE], own_production: true, customer_class: "C", market: " Norge " }),
    row({ competitor_status: "unknown", customer_class: "B", account_manager_id: "u2", account_manager_name: "Sælger 2" }),
    row({ competitor_status: "sole_supplier", market: null, account_manager_id: null, account_manager_name: null }),
    row({ account_manager_id: "u2", account_manager_name: "Sælger 2" }),
  ];
  const r = competitorReport(rows, competitors, texts);

  it("counts how well the field is filled in", () => {
    expect(r.total).toMatchObject({ customers: 6, filled: 5, notFilled: 1, unknown: 1, sole: 1, known: 3, pct: 83 });
    expect(r.byClass.A).toMatchObject({ customers: 3, filled: 2, pct: 67 });
    expect(r.byClass.B).toMatchObject({ customers: 2, filled: 2, pct: 100 });
    expect(r.byClass.C.pct).toBe(100);
    expect(r.ownProduction).toBe(1);
    expect(r.removed).toBe(1);
  });

  it("counts customers, main supplier, class and markets per competitor", () => {
    expect(r.competitors.map((c) => c.name)).toEqual(["Alfa", "Beta", "Gammel"]);
    const alfa = r.competitors[0];
    expect(alfa).toMatchObject({ customers: 2, main: 1, sharePct: 67, byClass: { A: 1, B: 1, C: 0 } });
    expect(alfa.topMarkets).toEqual([{ market: "Danmark", customers: 1 }, { market: "Norge", customers: 1 }]);
    expect(r.competitors[2]).toMatchObject({ isActive: false, customers: 1, topMarkets: [{ market: "Norge", customers: 1 }] });
  });

  it("shows active competitors without customers, hides unused inactive ones", () => {
    const empty = competitorReport([], competitors, texts);
    expect(empty.competitors.map((c) => [c.name, c.customers, c.sharePct])).toEqual([["Alfa", 0, null], ["Beta", 0, null]]);
    expect(empty.total.pct).toBeNull();
  });

  it("groups per account manager and market, missing ones last", () => {
    expect(r.owners.map((o) => [o.label, o.fill.customers, o.fill.pct])).toEqual([
      ["Sælger 1", 3, 100],
      ["Sælger 2", 2, 50],
      ["Ingen ansvarlig", 1, 100],
    ]);
    expect(r.markets.map((m) => [m.label, m.fill.customers, m.top?.name ?? null])).toEqual([
      ["Danmark", 3, "Alfa"],
      ["Norge", 2, "Alfa"],
      ["Intet marked", 1, null],
    ]);
  });
});
