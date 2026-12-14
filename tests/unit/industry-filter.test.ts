import { describe, expect, it } from "vitest";
import { parseListParams, toQueryString } from "@/domain/organizations/list-params";
import { describeListFilters } from "@/domain/organizations/list-filter-text";
import { da } from "@/i18n/da";

describe("industry filter in the customer list", () => {
  it("accepts the known industries and 'ikke-udfyldt', and nothing else", () => {
    expect(parseListParams({ branche: "stairs" }).branche).toBe("stairs");
    expect(parseListParams({ branche: "ikke-udfyldt" }).branche).toBe("ikke-udfyldt");
    expect(parseListParams({ branche: "wine_boxes" }).branche).toBe("wine_boxes");
    expect(parseListParams({ branche: "drop table" }).branche).toBe("");
    expect(parseListParams({}).branche).toBe("");
  });

  it("is kept in the URL", () => {
    expect(toQueryString({ branche: "diy", klasse: "A" })).toBe("?branche=diy&klasse=A");
  });

  it("is described in words for the Excel export", () => {
    expect(describeListFilters(da, parseListParams({ branche: "window" }), [])).toBe("Branche: Vindue");
    expect(describeListFilters(da, parseListParams({ branche: "cheese_boards" }), [])).toBe("Branche: Osteplader");
    expect(describeListFilters(da, parseListParams({ branche: "ikke-udfyldt" }), [])).toBe("Branche ikke udfyldt");
  });
});
