import { describe, expect, it } from "vitest";
import { groupTotals, groupTree } from "@/domain/organizations/groups";

const m = (id: string, parent: string | null, s12: number | null, cur = "DKK", m3: number | null = null) => ({
  id, name: id, parent_organization_id: parent, sales_12m_amount: s12, sales_24m_amount: null, sales_36m_amount: null,
  sales_12m_volume_m3: m3, sales_currency: cur, annual_potential_amount: null, annual_potential_currency: "DKK", annual_potential_m3: null,
  open_opportunity_count: 1,
});

describe("groups of companies", () => {
  const members = [m("Holding", null, null), m("Datter B", "Holding", 100, "DKK", 10), m("Datter A", "Holding", 50, "EUR", 5), m("A1", "Datter A", 20, "EUR")];

  it("lists the top company first, then subsidiaries by name, with levels", () => {
    expect(groupTree(members, "Holding").map((x) => `${x.level}:${x.member.id}`)).toEqual(["0:Holding", "1:Datter A", "2:A1", "1:Datter B"]);
  });

  it("adds up per currency and in m³", () => {
    const t = groupTotals(members);
    expect(t.count).toBe(4);
    expect(t.sales12).toEqual([{ currency: "DKK", amount: 100 }, { currency: "EUR", amount: 70 }]);
    expect(t.sales24).toEqual([]);
    expect(t.m3).toBe(15);
    expect(t.potentialM3).toBeNull();
    expect(t.openOpportunities).toBe(4);
  });
});
