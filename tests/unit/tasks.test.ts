import { describe, expect, it } from "vitest";
import { frontPageTaskSchema, taskToInteraction } from "@/domain/tasks/schema";

describe("reminders from the front page", () => {
  const base = { type: "reminder", due_on: "2026-12-10", note: "Lav tilbud" };
  it("may be without a customer (a private reminder)", () => {
    expect(frontPageTaskSchema.parse({ ...base, organization_id: "" })).toMatchObject({ organization_id: null, type: "reminder" });
  });
  it("accepts a customer and rejects nonsense ids", () => {
    const id = "6f1c2b9e-1d2a-4c3b-9e8f-0a1b2c3d4e5f";
    expect(frontPageTaskSchema.parse({ ...base, organization_id: id }).organization_id).toBe(id);
    expect(frontPageTaskSchema.safeParse({ ...base, organization_id: "abc" }).success).toBe(false);
  });
  it("needs a note and a date", () => {
    expect(frontPageTaskSchema.safeParse({ ...base, note: " " }).success).toBe(false);
    expect(frontPageTaskSchema.safeParse({ ...base, due_on: "" }).success).toBe(false);
  });
  it("a reminder is logged as 'Andet' when done on a customer", () => {
    expect(taskToInteraction.reminder).toBe("other");
  });
});
