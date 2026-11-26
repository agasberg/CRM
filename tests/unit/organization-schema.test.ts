import { describe, expect, it } from "vitest";
import { normalizeCvr, normalizeWebsite, organizationSchema } from "@/domain/organizations/schema";
import { escapeLike, parseListParams, toQueryString } from "@/domain/organizations/list-params";
import { safeNextPath } from "@/lib/safe-redirect";

const base = {
  name: "Test A/S",
  status: "active",
  customer_class: "A",
  account_manager_id: "6f1c1b7e-7a4c-4b8e-9d1a-2f3e4d5c6b7a",
};

describe("customer card validation", () => {
  it("accepts the four required fields only", () => {
    const r = organizationSchema.safeParse(base);
    expect(r.success).toBe(true);
    expect(r.data?.country).toBe("DK");
    expect(r.data?.cvr).toBeNull();
  });

  it("requires a name", () => {
    const r = organizationSchema.safeParse({ ...base, name: "   " });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].message).toBe("Kundenavn skal udfyldes");
  });

  it("normalises CVR and rejects invalid ones", () => {
    expect(normalizeCvr("DK 12 34 56 78")).toBe("12345678");
    expect(organizationSchema.safeParse({ ...base, cvr: "DK12345678" }).data?.cvr).toBe("12345678");
    expect(organizationSchema.safeParse({ ...base, cvr: "1234" }).success).toBe(false);
  });

  it("only allows http(s) websites and adds https://", () => {
    expect(normalizeWebsite("firma.dk")).toBe("https://firma.dk");
    expect(organizationSchema.safeParse({ ...base, website: "firma.dk" }).data?.website).toBe("https://firma.dk");
    expect(organizationSchema.safeParse({ ...base, website: "javascript:alert(1)" }).success).toBe(false);
  });

  it("parses Danish amounts and rejects negative numbers", () => {
    expect(organizationSchema.safeParse({ ...base, annual_potential_dkk: "1.250.000,50" }).data?.annual_potential_dkk).toBe(1250000.5);
    expect(organizationSchema.safeParse({ ...base, annual_potential_dkk: "-5" }).success).toBe(false);
    expect(organizationSchema.safeParse({ ...base, employee_count: "12,5" }).success).toBe(false);
  });

  it("rejects unknown enum values", () => {
    expect(organizationSchema.safeParse({ ...base, status: "deleted" }).success).toBe(false);
    expect(organizationSchema.safeParse({ ...base, industry: "cars" }).success).toBe(false);
    expect(organizationSchema.safeParse({ ...base, industry: "" }).data?.industry).toBeNull();
  });
});

describe("customer list URL parameters", () => {
  it("ignores invalid values", () => {
    const p = parseListParams({ klasse: "Z", status: "x", sort: "drop table", side: "-3", ansvarlig: "abc" });
    expect(p).toMatchObject({ klasse: "", status: "", sort: "navn", side: 1, ansvarlig: "" });
  });

  it("round-trips through the query string, leaving out defaults", () => {
    const p = parseListParams({ q: "vindue", klasse: "A", besoeg: "forfalden" });
    expect(toQueryString(p)).toBe("?q=vindue&klasse=A&besoeg=forfalden");
  });

  it("escapes LIKE wildcards in searches", () => {
    expect(escapeLike("100%_a\\b")).toBe("100\\%\\_a\\\\b");
  });
});

describe("redirect after login", () => {
  it("only allows paths inside the app", () => {
    expect(safeNextPath("/kunder?x=1")).toBe("/kunder?x=1");
    expect(safeNextPath("https://evil.example")).toBe("/");
    expect(safeNextPath("//evil.example")).toBe("/");
    expect(safeNextPath("/\\evil.example")).toBe("/");
    expect(safeNextPath(null)).toBe("/");
  });
});
