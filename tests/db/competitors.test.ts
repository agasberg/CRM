/**
 * Fase 14: competitors on the customer.
 */
import { afterAll, describe, expect, it } from "vitest";
import { actAs, actAsSystem, closePool, createOrganization, createUser, inTransaction, type Db } from "./helpers";

afterAll(closePool);

async function expectError(db: Db, run: () => Promise<unknown>, pattern: RegExp) {
  await db.query("savepoint sp");
  await expect(run()).rejects.toThrow(pattern);
  await db.query("rollback to savepoint sp");
}

async function competitor(db: Db, name: string) {
  return (await db.query("insert into public.competitors (name) values ($1) returning id", [name])).rows[0].id as string;
}

describe("competitors", () => {
  it("come with five placeholders, and names are unique regardless of case and spaces", () =>
    inTransaction(async (db) => {
      const { rows } = await db.query("select name from public.competitors where name like 'Konkurrent _' order by name");
      expect(rows.map((r) => r.name)).toEqual(["Konkurrent 1", "Konkurrent 2", "Konkurrent 3", "Konkurrent 4", "Konkurrent 5"]);
      await competitor(db, "Moelven");
      await expectError(db, () => competitor(db, " moelven "), /competitors_name_key/);
    }));

  it("only admins can change the list; everyone can read it", () =>
    inTransaction(async (db) => {
      const admin = await createUser(db, "admin");
      const sales = await createUser(db, "sales");
      const ro = await createUser(db, "read_only");
      await actAs(db, sales);
      await expectError(db, () => competitor(db, "Snyd"), /row-level security/);
      expect((await db.query("update public.competitors set name = 'X'")).rowCount).toBe(0);
      await actAs(db, ro);
      expect((await db.query("select count(*)::int as n from public.competitors")).rows[0].n).toBeGreaterThanOrEqual(5);
      await actAs(db, admin);
      const id = await competitor(db, "Ny konkurrent");
      expect((await db.query("update public.competitors set is_active = false where id = $1", [id])).rowCount).toBe(1);
    }));

  it("a customer's answer must make sense", () =>
    inTransaction(async (db) => {
      const sales = await createUser(db, "sales");
      const org = await createOrganization(db, sales);
      const a = await competitor(db, "A-trælast");
      const b = await competitor(db, "B-trælast");
      const set = (sql: string, args: unknown[] = []) => db.query(`update public.organizations set ${sql} where id = $1`, [org, ...args]);

      await set("competitor_status = 'unknown'");
      await set("competitor_status = 'sole_supplier'");
      await set("competitor_status = 'known', competitor_ids = array[$2, $3, $2]::uuid[], main_competitor_id = $3", [a, b]);
      expect((await db.query("select competitor_ids from public.organizations where id = $1", [org])).rows[0].competitor_ids).toEqual([a, b]);
      await set("competitor_ids = '{}', main_competitor_id = null, own_production = true");

      await expectError(db, () => set("competitor_status = 'unknown'"), /organizations_competitors_consistent/);
      await expectError(db, () => set("competitor_status = 'known', own_production = false"), /organizations_competitors_consistent/);
      await expectError(db, () => set("competitor_ids = array[$2]::uuid[], main_competitor_id = $3", [a, b]), /organizations_competitors_consistent/);
      await expectError(db, () => set("competitor_ids = array[gen_random_uuid()]"), /Unknown competitor/);
    }));

  it("a used competitor cannot be deleted, an unused one can; usage is counted; changes are logged", () =>
    inTransaction(async (db) => {
      const admin = await createUser(db, "admin");
      const org = await createOrganization(db, admin);
      const used = await competitor(db, "Brugt");
      const unused = await competitor(db, "Ubrugt");
      await db.query("update public.organizations set competitor_status = 'known', competitor_ids = array[$2]::uuid[] where id = $1", [org, used]);

      await actAs(db, admin);
      await expectError(db, () => db.query("delete from public.competitors where id = $1", [used]), /used on customers/);
      expect((await db.query("delete from public.competitors where id = $1", [unused])).rowCount).toBe(1);
      const usage = (await db.query("select customer_count from public.competitor_usage where id = $1", [used])).rows[0];
      expect(usage.customer_count).toBe(1);

      await actAsSystem(db);
      const log = (await db.query(
        "select changes from public.audit_log where table_name = 'organizations' and record_id = $1 and action = 'update'", [org])).rows[0];
      expect(Object.keys(log.changes).sort()).toEqual(["competitor_ids", "competitor_status"]);

      // The views and the list filter see the columns
      const row = (await db.query("select competitor_status, own_production from public.organization_overview where id = $1", [org])).rows[0];
      expect(row).toEqual({ competitor_status: "known", own_production: false });
      expect((await db.query("select count(*)::int as n from public.organization_map where competitor_ids @> array[$1]::uuid[]", [used])).rows[0].n).toBe(1);
    }));
});
