import { describe, expect, it } from "vitest";
import { negotiateLocale, isLocale } from "@/i18n/locales";
import { da } from "@/i18n/da";
import { en } from "@/i18n/en";
import { formatFileSize } from "@/domain/documents/file-types";
import { issueText, vm } from "@/domain/validation";
import { formatters, parseNumber, toSchemaNumber } from "@/lib/format";

describe("negotiateLocale (browser language on the first visit)", () => {
  it("defaults to Danish without a header", () => {
    expect(negotiateLocale(null)).toBe("da");
    expect(negotiateLocale("")).toBe("da");
  });
  it("picks Danish or English in the browser's order", () => {
    expect(negotiateLocale("da-DK,da;q=0.9,en;q=0.8")).toBe("da");
    expect(negotiateLocale("en-GB,en;q=0.9,da;q=0.8")).toBe("en");
    expect(negotiateLocale("en;q=0.5,da;q=0.9")).toBe("da");
  });
  it("gives Norwegian and Swedish Danish, other languages English", () => {
    expect(negotiateLocale("nb-NO")).toBe("da");
    expect(negotiateLocale("sv-SE,en;q=0.5")).toBe("da");
    expect(negotiateLocale("de-DE,nl;q=0.8")).toBe("en");
  });
  it("ignores languages with q=0", () => {
    expect(negotiateLocale("da;q=0,en")).toBe("en");
  });
  it("only accepts known language codes", () => {
    expect(isLocale("da")).toBe(true);
    expect(isLocale("en")).toBe(true);
    expect(isLocale("de")).toBe(false);
    expect(isLocale(undefined)).toBe(false);
  });
});

describe("dates, numbers and money follow the language", () => {
  const fda = formatters("da");
  const fen = formatters("en");
  it("formats dates", () => {
    expect(fda.date("2026-12-08")).toBe("08.12.2026");
    expect(fen.date("2026-12-08")).toBe("08/12/2026");
  });
  it("formats numbers", () => {
    expect(fda.number(1250.5)).toBe("1.250,5");
    expect(fen.number(1250.5)).toBe("1,250.5");
  });
  it("formats money", () => {
    expect(fda.money(1250)).toBe("1.250 kr.");
    expect(fen.money(1250)).toBe("DKK 1,250");
    expect(fen.money(99.5, "EUR")).toBe("EUR 99.5");
    expect(fen.moneyTotals([])).toBe("DKK 0");
  });
  it("reads numbers the way each language writes them", () => {
    expect(parseNumber("1.250,50", "da")).toBe(1250.5);
    expect(parseNumber("1,250.50", "en")).toBe(1250.5);
    expect(parseNumber("DKK 1,250", "en")).toBe(1250);
    expect(Number.isNaN(parseNumber("abc", "en"))).toBe(true);
  });
  it("turns English numbers into the form the schemas read", () => {
    expect(toSchemaNumber("1,250.50", "en")).toBe("1250,5");
    expect(toSchemaNumber("1.250,50", "da")).toBe("1.250,50");
    expect(toSchemaNumber("abc", "en")).toBe("abc");
  });
  it("formats file sizes", () => {
    expect(formatFileSize(1572864, "da")).toBe("1,5 MB");
    expect(formatFileSize(1572864, "en")).toBe("1.5 MB");
    expect(formatFileSize(2048, "en")).toBe("2 kB");
  });
});

describe("dictionaries", () => {
  /** Every key path in an object, with "fn" or "text" for the leaf kind. */
  function shape(value: unknown, path = ""): string[] {
    if (typeof value === "function") return [`${path}:fn`];
    if (typeof value === "string") return [`${path}:text`];
    if (Array.isArray(value)) return [`${path}:list${value.length}`];
    if (value && typeof value === "object") {
      return Object.keys(value).sort().flatMap((k) => shape((value as Record<string, unknown>)[k], `${path}.${k}`));
    }
    return [`${path}:${typeof value}`];
  }

  it("English has exactly the same texts as Danish", () => {
    expect(shape(en)).toEqual(shape(da));
  });

  it("has no empty texts", () => {
    // labels.visitSource.none is empty on purpose: nothing is shown for it.
    const empty = (obj: unknown, path = ""): string[] =>
      typeof obj === "string"
        ? (obj.trim() === "" && path !== ".labels.visitSource.none" ? [path] : [])
        : obj && typeof obj === "object"
          ? Object.entries(obj).flatMap(([k, v]) => empty(v, `${path}.${k}`))
          : [];
    expect(empty(da)).toEqual([]);
    expect(empty(en)).toEqual([]);
  });

  it("translates validation message keys", () => {
    expect(issueText(da, vm("maxChars", 200))).toBe("Højst 200 tegn");
    expect(issueText(en, vm("maxChars", 200))).toBe("At most 200 characters");
    expect(issueText(en, "Some text from zod")).toBe("Some text from zod");
  });
});
