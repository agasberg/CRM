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

describe("fase 15: many customers at once, and import", () => {
  it("bulk_set_competitors adds, removes and sets answers, and only touches what changes", () =>
    inTransaction(async (db) => {
      const sales = await createUser(db, "sales");
      const one = await createOrganization(db, sales);
      const two = await createOrganization(db, sales);
      const a = await competitor(db, "Bulk A");
      const b = await competitor(db, "Bulk B");
      await db.query("update public.organizations set competitor_status = 'known', competitor_ids = array[$2]::uuid[], main_competitor_id = $2 where id = $1", [one, a]);
      await actAs(db, sales);
      const run = async (action: string, comp: string | null = null) =>
        (await db.query("select public.bulk_set_competitors($1::uuid[], $2, $3) as n", [[one, two], action, comp])).rows[0].n as number;
      const state = async () =>
        (await db.query("select id, competitor_status as s, competitor_ids as ids, main_competitor_id as main, own_production as own from public.organizations where id = any($1::uuid[]) order by id = $2 desc", [[one, two], one])).rows;

      expect(await run("add", a)).toBe(1); // "one" already had A
      expect(await run("add", b)).toBe(2);
      expect((await state()).map((r) => [r.s, r.ids])).toEqual([["known", [a, b]], ["known", [a, b]]]);

      expect(await run("remove", a)).toBe(2);
      const after = await state();
      expect(after[0]).toMatchObject({ ids: [b], main: null }); // the main supplier went with it
      expect(await run("remove", b)).toBe(2);
      expect((await state()).map((r) => r.s)).toEqual([null, null]); // last one gone: not filled in

      expect(await run("own")).toBe(2);
      expect(await run("unknown")).toBe(2);
      expect((await state()).map((r) => [r.s, r.own])).toEqual([["unknown", false], ["unknown", false]]);
      expect(await run("unknown")).toBe(0);
      expect(await run("clear")).toBe(2);
      await expectError(db, () => run("add"), /Choose a competitor/);
      await expectError(db, () => run("drop"), /Unknown action/);

      await actAsSystem(db);
      const logged = await db.query("select count(*)::int as n from public.audit_log where table_name = 'organizations' and record_id = $1 and action = 'update'", [two]);
      expect(logged.rows[0].n).toBeGreaterThan(0);
    }));

  it("read-only users cannot use it", () =>
    inTransaction(async (db) => {
      const ro = await createUser(db, "read_only");
      await actAs(db, ro);
      await expectError(db, () => db.query("select public.bulk_set_competitors(array[gen_random_uuid()], 'clear')"), /Not allowed/);
    }));

  it("the import stores competitors", () =>
    inTransaction(async (db) => {
      const sales = await createUser(db, "sales");
      const a = await competitor(db, "Import A");
      await actAs(db, sales);
      const batch = (await db.query("select public.create_import_batch('t.xlsx', array['Ark'], '{}'::jsonb) as id")).rows[0].id;
      const rowData = [{
        name: "Importeret Konkurrentkunde", status: "active", customer_class: "C", account_manager_id: sales, country: "DK",
        competitor_status: "known", competitor_ids: [a], main_competitor_id: null, own_production: true, current_suppliers: "Import A + egen",
      }];
      await db.query("select public.import_organization_rows($1, $2::jsonb)", [batch, JSON.stringify(rowData)]);
      const r = (await db.query("select competitor_status, competitor_ids, own_production, current_suppliers from public.organizations where name = 'Importeret Konkurrentkunde'")).rows[0];
      expect(r).toEqual({ competitor_status: "known", competitor_ids: [a], own_production: true, current_suppliers: "Import A + egen" });
    }));
});
