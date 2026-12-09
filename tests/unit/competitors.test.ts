import { describe, expect, it } from "vitest";
import { da } from "@/i18n/da";
import { en } from "@/i18n/en";
import {
  competitorFilterLabel,
  competitorWords,
  describeCompetitors,
  resolveCompetitors,
} from "@/domain/organizations/competitors";
import { organizationSchema } from "@/domain/organizations/schema";
import { parseListParams } from "@/domain/organizations/list-params";
import { describeListFilters } from "@/domain/organizations/list-filter-text";
import { issueText } from "@/domain/validation";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const list = [
  { id: A, name: "Konkurrent 1" },
  { id: B, name: "Konkurrent 2" },
];
const none = { competitor_status: null, competitor_ids: [], main_competitor_id: null, own_production: false };

describe("resolveCompetitors (the four answers)", () => {
  it("keeps 'not filled in', 'don't know' and 'sole supplier' without suppliers", () => {
    expect(resolveCompetitors(none)).toEqual({ ok: true, value: none });
    expect(resolveCompetitors({ ...none, competitor_status: "unknown" })).toEqual({ ok: true, value: { ...none, competitor_status: "unknown" } });
    expect(resolveCompetitors({ ...none, competitor_status: "sole_supplier" }).ok).toBe(true);
  });
  it("ticking a supplier means 'known', even if the answer was not changed", () => {
    expect(resolveCompetitors({ ...none, competitor_ids: [A] })).toEqual({
      ok: true,
      value: { competitor_status: "known", competitor_ids: [A], main_competitor_id: null, own_production: false },
    });
    expect(resolveCompetitors({ ...none, own_production: true }).ok && resolveCompetitors({ ...none, own_production: true })).toMatchObject({
      value: { competitor_status: "known", own_production: true },
    });
  });
  it("keeps the main supplier only if it is ticked", () => {
    const r = resolveCompetitors({ competitor_status: "known", competitor_ids: [A, B, A], main_competitor_id: B, own_production: false });
    expect(r).toEqual({ ok: true, value: { competitor_status: "known", competitor_ids: [A, B], main_competitor_id: B, own_production: false } });
    const r2 = resolveCompetitors({ competitor_status: "known", competitor_ids: [A], main_competitor_id: B, own_production: false });
    expect(r2.ok && r2.value.main_competitor_id).toBeNull();
  });
  it("refuses answers that contradict each other", () => {
    expect(resolveCompetitors({ ...none, competitor_status: "unknown", competitor_ids: [A] })).toEqual({ ok: false, error: "competitorsConflict" });
    expect(resolveCompetitors({ ...none, competitor_status: "sole_supplier", own_production: true })).toEqual({ ok: false, error: "competitorsConflict" });
    expect(resolveCompetitors({ ...none, competitor_status: "known" })).toEqual({ ok: false, error: "chooseSupplier" });
  });
});

describe("the customer form", () => {
  const base = { name: "Test A/S", status: "active", customer_class: "A", account_manager_id: A, country: "DK" };
  it("reads the competitor fields", () => {
    const r = organizationSchema.safeParse({ ...base, competitor_status: "", competitor_ids: [A, B], main_competitor_id: A, own_production: "on" });
    expect(r.success && { s: r.data.competitor_status, ids: r.data.competitor_ids, main: r.data.main_competitor_id, own: r.data.own_production })
      .toEqual({ s: "known", ids: [A, B], main: A, own: true });
  });
  it("gives a message in the user's language for a contradiction", () => {
    const r = organizationSchema.safeParse({ ...base, competitor_status: "unknown", competitor_ids: A });
    expect(r.success).toBe(false);
    const issue = !r.success ? r.error.issues.find((i) => i.path[0] === "competitor_status") : undefined;
    expect(issueText(da, issue!.message)).toMatch(/Kender leverandørerne/);
    expect(issueText(en, issue!.message)).toMatch(/suppliers are known/);
  });
  it("refuses ids that are not ids", () => {
    expect(organizationSchema.safeParse({ ...base, competitor_ids: ["x"] }).success).toBe(false);
  });
});

describe("in words", () => {
  const w = competitorWords(da);
  it("names the main supplier first, then the rest, then own production", () => {
    expect(describeCompetitors({ competitor_status: "known", competitor_ids: [A, B], main_competitor_id: B, own_production: true }, list, w))
      .toBe("Konkurrent 2 (hovedleverandør), Konkurrent 1, Egen produktion");
    expect(describeCompetitors({ competitor_status: "known", competitor_ids: ["33333333-3333-4333-8333-333333333333"], main_competitor_id: null, own_production: false }, list, w))
      .toBe("Slettet konkurrent");
  });
  it("describes the other answers", () => {
    expect(describeCompetitors(none, list, w)).toBe("Ikke udfyldt");
    expect(describeCompetitors({ ...none, competitor_status: "unknown" }, list, w)).toBe("Ved ikke / ikke kendt");
    expect(describeCompetitors({ ...none, competitor_status: "sole_supplier" }, list, competitorWords(en))).toBe("None – we are the sole supplier");
  });
});

describe("the Konkurrent filter", () => {
  it("accepts the special answers and competitor ids only", () => {
    expect(parseListParams({ konkurrent: "ved-ikke" }).konkurrent).toBe("ved-ikke");
    expect(parseListParams({ konkurrent: A }).konkurrent).toBe(A);
    expect(parseListParams({ konkurrent: "drop table" }).konkurrent).toBe("");
  });
  it("is described in the Excel export", () => {
    expect(competitorFilterLabel(da, "ikke-udfyldt", list)).toBe("Konkurrenter ikke udfyldt");
    expect(describeListFilters(da, parseListParams({ klasse: "A", konkurrent: B }), [], list)).toBe("Klasse A · Konkurrent: Konkurrent 2");
  });
});
