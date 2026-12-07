import { describe, expect, it } from "vitest";
import { buildIcs, copenhagenToUtc, escapeText, foldLine } from "@/domain/calendar/ics";

const now = new Date("2026-12-07T10:00:00Z");

describe("calendar files (.ics)", () => {
  it("escapes special characters", () => {
    expect(escapeText("Møde; pris, tilbud\nlinje 2 \\ slut")).toBe("Møde\; pris\\, tilbud\\nlinje 2 \\\\ slut");
  });

  it("folds long lines at 75 bytes without splitting Danish letters", () => {
    const folded = foldLine(`SUMMARY:${"æ".repeat(60)}`);
    for (const line of folded.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    expect(folded.split("\r\n").map((l, i) => (i === 0 ? l : l.slice(1))).join("")).toBe(`SUMMARY:${"æ".repeat(60)}`);
  });

  it("converts Danish time to UTC in winter and summer", () => {
    expect(copenhagenToUtc("2026-12-10", "09:30").toISOString()).toBe("2026-12-10T08:30:00.000Z");
    expect(copenhagenToUtc("2027-06-10", "09:30").toISOString()).toBe("2027-06-10T07:30:00.000Z");
  });

  it("writes all-day visits and timed tasks", () => {
    const ics = buildIcs([
      { uid: "visit-1@crm", title: "Besøg: Houtbouw Noord", date: "2026-12-31", location: "Groningen", url: "https://crm.example/kunder/1" },
      { uid: "task-2@crm", title: "Ring: prøvelevering", date: "2026-12-10", time: "09:30:00" },
    ], "Mine aftaler", now);
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics).toContain("DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101");
    expect(ics).toContain("DTSTART:20261210T083000Z\r\nDTEND:20261210T090000Z");
    expect(ics).toContain("SUMMARY:Besøg: Houtbouw Noord");
    expect(ics).toContain("URL:https://crm.example/kunder/1");
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
  });
});
