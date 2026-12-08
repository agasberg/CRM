/**
 * Fase 9: saved views for the customer list, and mass edits.
 */
import { afterAll, describe, expect, it } from "vitest";
import { actAs, closePool, createOrganization, createUser, inTransaction, type Db } from "./helpers";

afterAll(closePool);

async function expectError(db: Db, run: () => Promise<unknown>, pattern: RegExp) {
  await db.query("savepoint sp");
  await expect(run()).rejects.toThrow(pattern);
  await db.query("rollback to savepoint sp");
}

describe("saved views", () => {
  it("are private unless shared, and only the owner can change them", () =>
    inTransaction(async (db) => {
      const a = await createUser(db, "sales", "A");
      const b = await createUser(db, "sales", "B");
      const ro = await createUser(db, "read_only", "R");
      await actAs(db, a);
      await db.query("insert into public.saved_views (name, query) values ('Mine A-kunder', 'klasse=A')");
      await db.query("insert into public.saved_views (name, query, shared) values ('Fælles forfaldne', 'besoeg=forfalden', true)");
      await expectError(db, () => db.query("insert into public.saved_views (name) values (' mine a-kunder ')"), /saved_views_owner_name_key/);

      await actAs(db, b);
      expect((await db.query("select name from public.saved_views")).rows.map((r) => r.name)).toEqual(["Fælles forfaldne"]);
      expect((await db.query("update public.saved_views set name = 'X'")).rowCount).toBe(0);
      expect((await db.query("delete from public.saved_views")).rowCount).toBe(0);
      await expectError(db, () => db.query("insert into public.saved_views (owner_id, name) values ($1, 'Snyd')", [a]), /row-level security/);

      // Read-only users can keep their own views too
      await actAs(db, ro);
      await db.query("insert into public.saved_views (name, query) values ('Min', 'q=x')");
      expect((await db.query("select count(*)::int as n from public.saved_views")).rows[0].n).toBe(2);
    }));
});

describe("mass edit", () => {
  it("read-only users cannot change customers in bulk", () =>
    inTransaction(async (db) => {
      const s = await createUser(db, "sales");
      const ro = await createUser(db, "read_only");
      const a = await createOrganization(db, s, { name: "A" });
      const b = await createOrganization(db, s, { name: "B" });
      await actAs(db, ro);
      const none = await db.query("update public.organizations set customer_class = 'A' where id = any($1)", [[a, b]]);
      expect(none.rowCount).toBe(0); // row-level security: read-only users see no rows they may change
      await actAs(db, s);
      const r = await db.query("update public.organizations set customer_class = 'A' where id = any($1)", [[a, b]]);
      expect(r.rowCount).toBe(2);
    }));
});
