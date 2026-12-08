import { describe, expect, it } from "vitest";
import { visitReport, type ReportRow } from "@/domain/reports/visit-report";

const r = (owner: string | null, cls: "A" | "B" | "C", state: string): ReportRow => ({
  account_manager_id: owner, account_manager_name: owner ? `Sælger ${owner}` : null, customer_class: cls, visit_state: state,
});

describe("visit report", () => {
  it("counts on time per class and per account manager, leaving out customers without fixed visits", () => {
    const rep = visitReport(
      [
        r("u1", "A", "ok"), r("u1", "A", "overdue"), r("u1", "B", "due_soon"), r("u1", "C", "exempt"),
        r("u2", "A", "never_visited"), r("u2", "C", "ok"), r(null, "C", "overdue"), r("u2", "B", "none"),
      ],
      [{ owner_id: "u1", occurred_on: "2026-12-01" }, { owner_id: "u1", occurred_on: "2026-03-01" }, { owner_id: "u2", occurred_on: "2025-01-01" }],
      "2026-12-08",
    );
    expect(rep.total).toMatchObject({ customers: 6, onTime: 3, overdue: 2, neverVisited: 1, exempt: 1, pct: 50 });
    expect(rep.byClass.A).toMatchObject({ customers: 3, onTime: 1, pct: 33 });
    expect(rep.byClass.C).toMatchObject({ customers: 2, onTime: 1, exempt: 1, pct: 50 });
    expect(rep.owners.map((o) => [o.name, o.total.pct, o.physicalVisits90d, o.physicalVisits12m])).toEqual([
      ["Sælger u1", 67, 1, 2],
      ["Sælger u2", 50, 0, 0],
      ["Ingen ansvarlig", 0, 0, 0],
    ]);
    expect(rep.owners[0].byClass.C.pct).toBeNull(); // only an exempt customer
  });
});
