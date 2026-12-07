import { describe, expect, it } from "vitest";
import { formatDate, formatMoney, formatNumber, parseDanishNumber, toDanishIsoDate } from "@/lib/format";
import { formatMoneyTotals } from "@/lib/format";

describe("Danish formatting", () => {
  it("formats dates as dd.mm.yyyy", () => {
    expect(formatDate("2026-03-05")).toBe("05.03.2026");
    expect(formatDate(null)).toBe("");
    expect(formatDate("ikke en dato")).toBe("");
  });

  it("uses the Danish calendar date for timestamps", () => {
    // 23:30 UTC on 31 Dec = 00:30 on 1 Jan in Denmark
    expect(formatDate("2026-12-31T23:30:00Z")).toBe("01.01.2027");
    expect(toDanishIsoDate(new Date("2026-06-30T22:30:00Z"))).toBe("2026-07-01"); // summer time
  });

  it("formats numbers and money", () => {
    expect(formatNumber(1234567.5)).toBe("1.234.567,5");
    expect(formatMoney(250000)).toBe("250.000 kr.");
    expect(formatMoney(1000, "EUR")).toBe("1.000 EUR");
    expect(formatMoney(null)).toBe("");
  });

  it("parses numbers typed the Danish way", () => {
    expect(parseDanishNumber("1.250.000,50")).toBe(1250000.5);
    expect(parseDanishNumber("1.250.000")).toBe(1250000);
    expect(parseDanishNumber("250000")).toBe(250000);
    expect(parseDanishNumber("1 250 000 kr.")).toBe(1250000);
    expect(parseDanishNumber("12,5")).toBe(12.5);
    expect(parseDanishNumber("-5.000")).toBe(-5000);
    expect(parseDanishNumber("-1.250,75")).toBe(-1250.75);
    expect(parseDanishNumber("")).toBeNull();
    expect(parseDanishNumber("abc")).toBeNaN();
  });
});

describe("money totals", () => {
  it("sums per currency and never mixes currencies", () => {
    expect(formatMoneyTotals([
      { currency: "EUR", amount: 1000 }, { currency: "DKK", amount: 250000 }, { currency: "DKK", amount: null }, { currency: "DKK", amount: 50000 },
    ])).toBe("300.000 kr. + 1.000 EUR");
    expect(formatMoneyTotals([])).toBe("0 kr.");
  });
});
