import { describe, expect, it } from "vitest";
import { daysBetween, overdueRatio, rankSuggestions } from "@/domain/visits/suggestions";

const today = "2026-12-01";
const row = (id: string, state: string, next: string | null, months: number, potential: number | null = null) => ({
  id, visit_state: state, next_visit_on: next, visit_interval_months: months, annual_potential_amount: potential,
});

describe("contact suggestions", () => {
  it("counts days between dates", () => {
    expect(daysBetween("2026-11-01", today)).toBe(30);
    expect(daysBetween("2026-03-29", "2026-03-30")).toBe(1); // across summer time change
  });

  it("puts never-visited first, then the most overdue relative to the class interval", () => {
    const ranked = rankSuggestions([
      row("c-1-month-late", "overdue", "2026-11-01", 12),
      row("a-2-months-late", "overdue", "2026-10-01", 3),
      row("never-small", "never_visited", null, 6, 10000),
      row("never-big", "never_visited", null, 6, 900000),
      row("b-ok", "ok", "2027-01-01", 6),
      row("b-soon", "due_soon", "2026-12-10", 6),
    ], today);
    expect(ranked.map((r) => r.id)).toEqual(["never-big", "never-small", "a-2-months-late", "c-1-month-late"]);
  });

  it("ratio: an A customer two months late is two-thirds of an interval late", () => {
    expect(overdueRatio(row("x", "overdue", "2026-10-02", 3), today)).toBeCloseTo(60 / 91.32, 3);
  });

  it("a visit planned after the class due date still counts from the class due date", () => {
    const late = { ...row("late-plan", "overdue", "2027-01-15", 3), due_by_class_on: "2026-10-02" };
    expect(overdueRatio(late, today)).toBeCloseTo(60 / 91.32, 3);
    expect(rankSuggestions([late, row("c", "overdue", "2026-11-01", 12)], today)[0].id).toBe("late-plan");
  });
});
