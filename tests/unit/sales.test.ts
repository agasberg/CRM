/** Pipeline rules (mirrors the CHECK constraints on sales_cases). */
import { describe, expect, it } from "vitest";
import { requiredForMove, salesCaseSchema } from "@/domain/sales/schema";

const base = {
  title: "Rammeaftale 2027",
  organization_id: "6f1c1b7e-7a4c-4b8e-9d1a-2f3e4d5c6b7a",
  owner_id: "11111111-1111-4111-8111-111111111111",
};
const issues = (input: object) => {
  const r = salesCaseSchema.safeParse({ ...base, ...input });
  return r.success ? [] : r.error.issues.map((i) => String(i.path[0]));
};

describe("sales case rules", () => {
  it("a lead needs no amount", () => {
    expect(issues({ stage: "lead" })).toEqual([]);
  });

  it("an opportunity needs amount, quote date and expected close date", () => {
    expect(issues({ stage: "opportunity" }).sort()).toEqual(["amount", "expected_close_date", "quote_date"]);
    const ok = salesCaseSchema.parse({ ...base, stage: "opportunity", amount: "450.000", quote_date: "2026-11-20", expected_close_date: "2026-12-31" });
    expect(ok.amount).toBe(450000);
    expect(ok.currency).toBe("DKK");
  });

  it("closing needs an outcome and date; lost and cancelled need a reason; won needs the final amount", () => {
    expect(issues({ stage: "closed" }).sort()).toEqual(["closed_on", "outcome"]);
    expect(issues({ stage: "closed", outcome: "lost", closed_on: "2026-12-01" })).toEqual(["outcome_reason"]);
    expect(issues({ stage: "closed", outcome: "cancelled", closed_on: "2026-12-01", outcome_reason: "  " })).toEqual(["outcome_reason"]);
    expect(issues({ stage: "closed", outcome: "won", closed_on: "2026-12-01" })).toEqual(["final_amount"]);
    expect(issues({ stage: "closed", outcome: "won", closed_on: "2026-12-01", final_amount: "1.250.000,50" })).toEqual([]);
    expect(issues({ stage: "closed", outcome: "lost", closed_on: "2026-12-01", outcome_reason: "Valgte konkurrent" })).toEqual([]);
  });

  it("a lead can be closed directly", () => {
    expect(issues({ stage: "closed", outcome: "cancelled", closed_on: "2026-12-01", outcome_reason: "Projekt droppet" })).toEqual([]);
  });

  it("re-opening clears outcome, reason, close date and final amount", () => {
    const r = salesCaseSchema.parse({ ...base, stage: "lead", outcome: "won", outcome_reason: "x", closed_on: "2026-12-01", final_amount: 5 });
    expect(r).toMatchObject({ outcome: null, outcome_reason: null, closed_on: null, final_amount: null });
  });

  it("accepts the supported currencies, defaults to DKK and rejects others", () => {
    expect(salesCaseSchema.parse({ ...base, stage: "lead", currency: "EUR" }).currency).toBe("EUR");
    expect(salesCaseSchema.parse({ ...base, stage: "lead", currency: "" }).currency).toBe("DKK");
    expect(salesCaseSchema.safeParse({ ...base, stage: "lead", currency: "USD" }).success).toBe(false);
  });

  it("tells the move dialog which fields are needed", () => {
    expect(requiredForMove("lead", null)).toEqual([]);
    expect(requiredForMove("opportunity", null)).toEqual(["amount", "quote_date", "expected_close_date"]);
    expect(requiredForMove("closed", "won")).toEqual(["closed_on", "final_amount"]);
    expect(requiredForMove("closed", "lost")).toEqual(["closed_on", "outcome_reason"]);
  });
});
