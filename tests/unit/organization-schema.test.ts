import { describe, expect, it } from "vitest";
import { formDataToObject, normalizeRegistrationNumber, normalizeWebsite, organizationSchema, salesFiguresKey } from "@/domain/organizations/schema";
import { escapeLike, parseListParams, toQueryString } from "@/domain/organizations/list-params";
import { safeNextPath } from "@/lib/safe-redirect";
import { issueText } from "@/domain/validation";
import { da } from "@/i18n/da";
import { en } from "@/i18n/en";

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
    expect(r.data?.registration_number).toBeNull();
    expect(r.data?.annual_potential_currency).toBe("DKK");
    expect(r.data?.wood_species).toEqual([]);
  });

  it("requires a name", () => {
    const r = organizationSchema.safeParse({ ...base, name: "   " });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].message).toBe("customerNameRequired");
    expect(issueText(da, r.error!.issues[0].message)).toBe("Kundenavn skal udfyldes");
    expect(issueText(en, r.error!.issues[0].message)).toBe("Customer name is required");
  });

  it("normalises registration numbers and only requires 8 digits for Danish customers", () => {
    expect(normalizeRegistrationNumber("DK 12 34 56 78", "DK")).toBe("12345678");
    expect(normalizeRegistrationNumber("BE 0123.456.789", "BE")).toBe("0123456789");
    expect(normalizeRegistrationNumber("nl-8765-4321", "NL")).toBe("87654321");
    expect(organizationSchema.safeParse({ ...base, registration_number: "DK12345678" }).data?.registration_number).toBe("12345678");
    expect(organizationSchema.safeParse({ ...base, registration_number: "1234" }).success).toBe(false);
    const be = organizationSchema.safeParse({ ...base, country: "BE", registration_number: "BE 0123.456.789" });
    expect(be.data?.registration_number).toBe("0123456789");
    const nl = organizationSchema.safeParse({ ...base, country: "NL", registration_number: "KvK 87654321" });
    expect(nl.success).toBe(true);
  });

  it("handles currencies, m3, wood species and sales figures", () => {
    const r = organizationSchema.safeParse({
      ...base,
      annual_potential_amount: "1.250.000", annual_potential_currency: "eur", annual_potential_m3: "1.500,5",
      customer_turnover_amount: "25.000.000", customer_turnover_currency: "SEK",
      wood_species: ["pine", "spruce", "pine"],
      sales_12m_amount: "-5.000", sales_currency: "EUR", sales_as_of: "2026-11-30",
    });
    expect(r.success).toBe(true);
    expect(r.data).toMatchObject({
      annual_potential_amount: 1250000, annual_potential_currency: "EUR", annual_potential_m3: 1500.5,
      customer_turnover_amount: 25000000, customer_turnover_currency: "SEK",
      wood_species: ["pine", "spruce"], sales_12m_amount: -5000, sales_currency: "EUR",
    });
    expect(organizationSchema.safeParse({ ...base, annual_potential_currency: "USD" }).success).toBe(false);
    expect(organizationSchema.safeParse({ ...base, wood_species: "oak" }).success).toBe(false);
    expect(organizationSchema.safeParse({ ...base, annual_potential_m3: "-1" }).success).toBe(false);
  });

  it("accepts its own output again (the server re-checks rows from the browser)", () => {
    const once = organizationSchema.parse({ ...base, country: "BE", registration_number: "BE 0123.456.789", website: "x.be", wood_species: ["pine"] });
    const twice = organizationSchema.parse(once);
    expect(twice).toEqual(once);
    const minimal = organizationSchema.parse(base);
    expect(organizationSchema.parse(minimal)).toEqual(minimal);
  });

  it("collects checkbox groups into arrays", () => {
    const fd = new FormData();
    fd.append("wood_species", "pine");
    fd.append("wood_species", "spruce");
    fd.append("name", "X");
    expect(formDataToObject(fd)).toEqual({ wood_species: ["pine", "spruce"], name: "X" });
  });

  it("detects changed sales figures", () => {
    const a = { sales_12m_amount: 1000, sales_24m_amount: null, sales_36m_amount: null, sales_12m_volume_m3: null, sales_currency: "DKK", sales_as_of: null };
    expect(salesFiguresKey(a)).toBe(salesFiguresKey({ ...a, sales_12m_amount: "1000" }));
    expect(salesFiguresKey(a)).not.toBe(salesFiguresKey({ ...a, sales_12m_amount: 1001 }));
    expect(salesFiguresKey(a)).not.toBe(salesFiguresKey({ ...a, sales_12m_volume_m3: 850 }));
  });

  it("only allows http(s) websites and adds https://", () => {
    expect(normalizeWebsite("firma.dk")).toBe("https://firma.dk");
    expect(organizationSchema.safeParse({ ...base, website: "firma.dk" }).data?.website).toBe("https://firma.dk");
    expect(organizationSchema.safeParse({ ...base, website: "javascript:alert(1)" }).success).toBe(false);
  });

  it("parses Danish amounts and rejects negative numbers", () => {
    expect(organizationSchema.safeParse({ ...base, annual_potential_amount: "1.250.000,50" }).data?.annual_potential_amount).toBe(1250000.5);
    expect(organizationSchema.safeParse({ ...base, annual_potential_amount: "-5" }).success).toBe(false);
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
