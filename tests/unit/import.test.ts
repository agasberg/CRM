/**
 * Excel import: column mapping and value parsing.
 * The headers below are the real headers from the customer overview sheet.
 */
import { describe, expect, it } from "vitest";
import { autoMap, normalizeHeader } from "@/domain/import/fields";
import { da } from "@/i18n/da";
import { buildRow, matchUser, type ImportOptions, type SheetSettings } from "@/domain/import/rows";
import { findInFileDuplicates, normalizeCompanyName } from "@/domain/import/duplicates";
import {
  parseAmount, parseClass, parseCountry, parseDate, parseIndustry, parseStatus, parseWoodSpecies, splitAddress,
} from "@/domain/import/values";

const realHeaders = [
  "Navn", "website", "Land", "Adresse", "Company registration number", "Telefonnummer", "email", "Ansvarlig sælger",
  "Sector", "Hvilke træsorter bruger de?", "Turnover", "Potential annual consumtion in m3", "Rating           A-B-C",
  "Own Production / Suppliers", "Frequency", "Last visit / contact", "Comments",
];

describe("automatic column mapping", () => {
  it("maps every column of the real sheet", () => {
    expect(autoMap(realHeaders)).toEqual([
      "name", "website", "country", "address", "registration_number", "main_phone", "general_email", "account_manager",
      "industry", "wood_species", "customer_turnover_amount", "annual_potential_m3", "customer_class",
      "competitors", "ignore", "last_contact_on", "comment",
    ]);
  });

  it("normalises spacing and punctuation in headers", () => {
    expect(normalizeHeader("Rating           A-B-C")).toBe("rating a b c");
    expect(normalizeHeader("  Hvilke træsorter bruger de? ")).toBe("hvilke træsorter bruger de");
  });

  it("uses each field only once and ignores unknown or empty headers", () => {
    expect(autoMap(["Navn", "Firma", "", "Noget helt andet"])).toEqual(["name", "ignore", "ignore", "ignore"]);
  });
});

describe("value parsing", () => {
  it("reads countries in Danish, English, Dutch and French", () => {
    expect(parseCountry("Nederland")).toBe("NL");
    expect(parseCountry("Holland")).toBe("NL");
    expect(parseCountry("België")).toBe("BE");
    expect(parseCountry("Belgique")).toBe("BE");
    expect(parseCountry("luxembourg")).toBe("LU");
    expect(parseCountry("DK")).toBe("DK");
    expect(parseCountry("")).toBeNull();
    expect(parseCountry("Atlantis")).toBeUndefined();
  });

  it("reads customer class written in different ways", () => {
    expect(parseClass("A")).toBe("A");
    expect(parseClass(" b ")).toBe("B");
    expect(parseClass("A-kunde")).toBe("A");
    expect(parseClass("Class C")).toBe("C");
    expect(parseClass("")).toBeNull();
    expect(parseClass("X")).toBeUndefined();
  });

  it("reads status words", () => {
    expect(parseStatus("Aktiv")).toBe("active");
    expect(parseStatus("prospect")).toBe("prospect");
    expect(parseStatus("Inactive")).toBe("inactive");
    expect(parseStatus("måske")).toBeUndefined();
  });

  it("maps sectors to the industries", () => {
    expect(parseIndustry("Windows & doors")).toBe("window");
    expect(parseIndustry("Kozijnen")).toBe("window");
    expect(parseIndustry("Stairs")).toBe("stairs");
    expect(parseIndustry("Meubelindustrie")).toBe("furniture");
    expect(parseIndustry("Bouwmarkt")).toBe("diy");
    expect(parseIndustry("Kister")).toBe("coffins");
    expect(parseIndustry("Coffins")).toBe("coffins");
    expect(parseIndustry("Vinkasser")).toBe("wine_boxes");
    expect(parseIndustry("Weinkisten")).toBe("wine_boxes");
    expect(parseIndustry("Osteplader")).toBe("cheese_boards");
    expect(parseIndustry("Cheese boards")).toBe("cheese_boards");
    expect(parseIndustry("Pallets")).toBe("other");
    expect(parseIndustry("")).toBeNull();
  });

  it("reads wood species including trade names", () => {
    expect(parseWoodSpecies("Fyr og gran")).toEqual({ species: ["pine", "spruce"], unknown: [] });
    expect(parseWoodSpecies("Redwood / Whitewood")).toEqual({ species: ["pine", "spruce"], unknown: [] });
    expect(parseWoodSpecies("Vuren, eiken")).toEqual({ species: ["spruce"], unknown: ["eiken"] });
    expect(parseWoodSpecies("")).toEqual({ species: [], unknown: [] });
  });

  it("reads amounts in Danish and English notation with currency and multipliers", () => {
    expect(parseAmount(1250000)).toEqual({ value: 1250000, currency: null });
    expect(parseAmount("1.250.000,50")).toEqual({ value: 1250000.5, currency: null });
    expect(parseAmount("1,250,000.50")).toEqual({ value: 1250000.5, currency: null });
    expect(parseAmount("€ 2,5 mio")).toEqual({ value: 2500000, currency: "EUR" });
    expect(parseAmount("3.2m EUR")).toEqual({ value: 3200000, currency: "EUR" });
    expect(parseAmount("750k")).toEqual({ value: 750000, currency: null });
    expect(parseAmount("1 250 000 kr.")).toEqual({ value: 1250000, currency: "DKK" });
    expect(parseAmount("SEK 400.000")).toEqual({ value: 400000, currency: "SEK" });
    expect(parseAmount("-5.000")).toEqual({ value: -5000, currency: null });
    expect(parseAmount("")).toBeNull();
    expect(parseAmount("ca. en del")).toBeUndefined();
  });

  it("reads dates from Excel and typed text (day first)", () => {
    expect(parseDate(new Date(Date.UTC(2026, 2, 15)))).toBe("2026-03-15");
    expect(parseDate(46096)).toBe("2026-03-15"); // Excel serial number
    expect(parseDate("15-03-2026")).toBe("2026-03-15");
    expect(parseDate("15.3.26")).toBe("2026-03-15");
    expect(parseDate("2026-03-15")).toBe("2026-03-15");
    expect(parseDate("03/2026")).toBe("2026-03-01");
    expect(parseDate("marts 2026")).toBe("2026-03-01");
    expect(parseDate("12 oktober 2025")).toBe("2025-10-12");
    expect(parseDate("31-02-2026")).toBeUndefined();
    expect(parseDate("snart")).toBeUndefined();
    expect(parseDate("")).toBeNull();
  });

  it("splits addresses for the Benelux countries and Denmark", () => {
    expect(splitAddress("Keizersgracht 123, 1015 CJ Amsterdam", "NL")).toEqual({ street: "Keizersgracht 123", postal_code: "1015 CJ", city: "Amsterdam", split: true });
    expect(splitAddress("Rue de la Loi 16, 1000 Bruxelles, Belgium", "BE")).toEqual({ street: "Rue de la Loi 16", postal_code: "1000", city: "Bruxelles", split: true });
    expect(splitAddress("12 Rue du Fort, L-1234 Luxembourg", "LU")).toEqual({ street: "12 Rue du Fort", postal_code: "L-1234", city: "Luxembourg", split: true });
    expect(splitAddress("Hovedgaden 12 8000 Aarhus C", "DK")).toEqual({ street: "Hovedgaden 12", postal_code: "8000", city: "Aarhus C", split: true });
    expect(splitAddress("Storgatan 5, 211 34 Malmö", "SE")).toEqual({ street: "Storgatan 5", postal_code: "211 34", city: "Malmö", split: true });
    expect(splitAddress("Industrieterrein De Hoek", "NL")).toEqual({ street: "Industrieterrein De Hoek", postal_code: null, city: null, split: false });
  });
});

describe("company names and duplicates", () => {
  it("removes legal forms and punctuation", () => {
    expect(normalizeCompanyName("Jensen Vinduer A/S")).toBe("jensen vinduer");
    expect(normalizeCompanyName("JENSEN-VINDUER ApS")).toBe("jensen vinduer");
    expect(normalizeCompanyName("Houtbouw Nederland B.V.")).toBe("houtbouw nederland");
    expect(normalizeCompanyName("Bois & Co S.A.")).toBe("bois");
  });

  it("finds repeated customers within the file", () => {
    const d = findInFileDuplicates([
      { index: 0, name: "Houtbouw B.V.", country: "NL", registration_number: "12345678" },
      { index: 1, name: "Andet Navn", country: "NL", registration_number: "12345678" },
      { index: 2, name: "HOUTBOUW", country: "NL", registration_number: null },
      { index: 3, name: "Nyt Firma", country: "BE", registration_number: "12345678" },
    ]);
    expect(d.get(1)).toEqual({ first: 0, by: "registration" });
    expect(d.get(2)).toEqual({ first: 0, by: "name" });
    expect(d.has(3)).toBe(false); // same number, other country
  });
});

describe("building a customer row", () => {
  const users = [{ id: "11111111-1111-4111-8111-111111111111", full_name: "Peter Hansen" }, { id: "22222222-2222-4222-8222-222222222222", full_name: "Anne Møller" }];
  const sheet: SheetSettings = { name: "Benelux", market: "Benelux", currency: "EUR", defaultCountry: "NL" };
  const options: ImportOptions = { status: "prospect", lastContactType: "physical_visit", defaultClass: "C", defaultAccountManagerId: users[0].id };
  const mapping = autoMap(realHeaders);
  const row = (cells: unknown[]) => buildRow(cells as never[], mapping, sheet, options, users, { index: 0, excelRow: 2 }, da);

  it("builds a complete row from the real sheet layout", () => {
    const r = row([
      "Houtbouw Nederland B.V.", "houtbouw.nl", "Nederland", "Keizersgracht 123, 1015 CJ Amsterdam", "NL 1234.5678",
      "+31 20 123 4567", "Info@Houtbouw.nl", "Anne", "Windows & doors", "Redwood/whitewood", "€ 12,5 mio", "1.500",
      "A", "Own production", "4 per year", "15-03-2026", "Interesseret i KD-behandlet fyr",
    ]);
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
    expect(r.values).toMatchObject({
      name: "Houtbouw Nederland B.V.", website: "https://houtbouw.nl", country: "NL", street: "Keizersgracht 123",
      postal_code: "1015 CJ", city: "Amsterdam", registration_number: "12345678", general_email: "info@houtbouw.nl",
      account_manager_id: users[1].id, industry: "window", wood_species: ["pine", "spruce"],
      customer_turnover_amount: 12500000, customer_turnover_currency: "EUR", annual_potential_m3: 1500,
      customer_class: "A", status: "prospect", market: "Benelux", current_suppliers: "Own production",
      last_contact_on: "2026-03-15", last_contact_type: "physical_visit", comment: "Interesseret i KD-behandlet fyr",
    });
  });

  it("uses defaults with warnings for unknown seller, class and bad values", () => {
    const r = row(["Bois SA", "", "Belgique", "Rue X 1", "", "", "ikke-en-mail", "Ukendt Sælger", "", "", "masser", "", "Z", "", "", "snart", ""]);
    expect(r.errors).toEqual([]);
    expect(r.values).toMatchObject({ account_manager_id: users[0].id, customer_class: "C", country: "BE", general_email: null, customer_turnover_amount: null });
    expect(r.warnings.join(" | ")).toMatch(/Ukendt Sælger/);
    expect(r.warnings.join(" | ")).toMatch(/kundeklasse "Z"/);
    expect(r.warnings.join(" | ")).toMatch(/Omsætning/);
    expect(r.warnings.join(" | ")).toMatch(/snart/);
    expect(r.warnings.join(" | ")).toMatch(/e-mail/);
  });

  it("rejects rows without a name", () => {
    const r = row(["", "x.nl", "NL"]);
    expect(r.values).toBeNull();
    expect(r.errors).toContain("Kundenavn mangler");
  });

  it("matches sellers by full name, first name or initials", () => {
    expect(matchUser("peter hansen", users)?.id).toBe(users[0].id);
    expect(matchUser("Anne", users)?.id).toBe(users[1].id);
    expect(matchUser("AM", users)?.id).toBe(users[1].id);
    expect(matchUser("Ole", users)).toBeNull();
  });
});
