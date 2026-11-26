/** Pipeline rules enforced by the database (CHECK constraints on sales_cases). */
import { afterAll, describe, expect, it } from "vitest";
import { closePool, createOrganization, createUser, inTransaction, type Db } from "./helpers";

afterAll(closePool);

async function insertCase(db: Db, org: string, owner: string, fields: Record<string, unknown>) {
  const cols = ["title", "organization_id", "owner_id", ...Object.keys(fields)];
  const vals = ["Sag", org, owner, ...Object.values(fields)];
  const ph = vals.map((_, i) => `$${i + 1}`).join(", ");
  return db.query(`insert into public.sales_cases (${cols.join(", ")}) values (${ph}) returning id`, vals);
}

async function rejects(db: Db, run: () => Promise<unknown>) {
  // The savepoint must exist BEFORE the failing statement runs.
  await db.query("savepoint s");
  await expect(run()).rejects.toThrow(/violates check constraint/);
  await db.query("rollback to savepoint s");
}

describe("sales case rules", () => {
  it("a lead needs no amount", () =>
    inTransaction(async (db) => {
      const u = await createUser(db, "admin");
      const org = await createOrganization(db, u);
      await insertCase(db, org, u, { stage: "lead" });
    }));

  it("an opportunity requires amount, quote date and expected close date", () =>
    inTransaction(async (db) => {
      const u = await createUser(db, "admin");
      const org = await createOrganization(db, u);
      await rejects(db, () => insertCase(db, org, u, { stage: "opportunity", amount: 1000 }));
      await insertCase(db, org, u, { stage: "opportunity", amount: 1000, quote_date: "2026-11-01", expected_close_date: "2026-12-31" });
    }));

  it("closing requires outcome and date; lost and cancelled require a reason", () =>
    inTransaction(async (db) => {
      const u = await createUser(db, "admin");
      const org = await createOrganization(db, u);
      await rejects(db, () => insertCase(db, org, u, { stage: "closed", closed_on: "2026-11-26" }));
      await rejects(db, () => insertCase(db, org, u, { stage: "closed", outcome: "lost", closed_on: "2026-11-26" }));
      await rejects(db, () => insertCase(db, org, u, { stage: "closed", outcome: "cancelled", outcome_reason: "  ", closed_on: "2026-11-26" }));
      await insertCase(db, org, u, { stage: "closed", outcome: "lost", outcome_reason: "Valgte konkurrent", closed_on: "2026-11-26" });
      await insertCase(db, org, u, { stage: "closed", outcome: "cancelled", outcome_reason: "Projekt droppet", closed_on: "2026-11-26" });
    }));

  it("won requires the final amount, and a lead may be closed directly", () =>
    inTransaction(async (db) => {
      const u = await createUser(db, "admin");
      const org = await createOrganization(db, u);
      await rejects(db, () => insertCase(db, org, u, { stage: "closed", outcome: "won", closed_on: "2026-11-26" }));
      await insertCase(db, org, u, { stage: "closed", outcome: "won", final_amount: 50000, closed_on: "2026-11-26" });
    }));

  it("an open case cannot have an outcome, so reopening clears it", () =>
    inTransaction(async (db) => {
      const u = await createUser(db, "admin");
      const org = await createOrganization(db, u);
      await rejects(db, () => insertCase(db, org, u, { stage: "lead", outcome: "won", final_amount: 1 }));
      const { rows } = await insertCase(db, org, u, { stage: "closed", outcome: "lost", outcome_reason: "Pris", closed_on: "2026-11-26" });
      await db.query("update public.sales_cases set stage = 'lead', outcome = null, closed_on = null where id = $1", [rows[0].id]);
    }));

  it("only the supported currencies are allowed", () =>
    inTransaction(async (db) => {
      const u = await createUser(db, "admin");
      const org = await createOrganization(db, u);
      await rejects(db, () => insertCase(db, org, u, { currency: "USD" }));
      for (const c of ["DKK", "SEK", "NOK", "EUR", "GBP"]) await insertCase(db, org, u, { currency: c });
    }));
});
