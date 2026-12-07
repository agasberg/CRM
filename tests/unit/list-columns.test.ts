import { describe, expect, it } from "vitest";
import { defaultColumns, normalizeColumns, parseColumns } from "@/domain/organizations/list-columns";
import { parseListParams } from "@/domain/organizations/list-params";

describe("customer list optional columns", () => {
  it("shows 12-month sales when nothing has been chosen yet", () => {
    expect(parseColumns(undefined)).toEqual(defaultColumns);
    expect(defaultColumns).toEqual(["salg12"]);
  });
  it("respects an empty choice (all columns turned off)", () => {
    expect(parseColumns("")).toEqual([]);
  });
  it("ignores unknown names and duplicates, and keeps a fixed order", () => {
    expect(parseColumns("salg36,hack,salg12,salg36")).toEqual(["salg12", "salg36"]);
    expect(normalizeColumns(["salg24", 5, null, " salg12 "])).toEqual(["salg12", "salg24"]);
  });
  it("allows sorting by the sales columns", () => {
    expect(parseListParams({ sort: "salg24", retning: "desc" })).toMatchObject({ sort: "salg24", retning: "desc" });
  });
});

import { quoteFilterValue } from "@/domain/organizations/list-params";

describe("PostgREST filter quoting", () => {
  it("wraps in quotes and escapes quotes and backslashes so commas and parentheses are safe", () => {
    expect(quoteFilterValue("%a,b(c)%")).toBe('"%a,b(c)%"');
    expect(quoteFilterValue('say "hi" \\ there')).toBe('"say \\"hi\\" \\\\ there"');
  });
});
