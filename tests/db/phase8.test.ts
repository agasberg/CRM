/**
 * Fase 8: groups of companies (koncerner) and the Business Central link.
 */
import { afterAll, describe, expect, it } from "vitest";
import { actAs, actAsSystem, closePool, createOrganization, createUser, inTransaction, type Db } from "./helpers";

afterAll(closePool);

async function expectError(db: Db, run: () => Promise<unknown>, pattern: RegExp) {
  await db.query("savepoint sp");
  await expect(run()).rejects.toThrow(pattern);
  await db.query("rollback to savepoint sp");
}

describe("groups of companies", () => {
  it("shows parent, top company and number of subsidiaries in the overview", () =>
    inTransaction(async (db) => {
      const u = await createUser(db, "sales");
      const top = await createOrganization(db, u, { name: "Holding A/S" });
      const mid = await createOrganization(db, u, { name: "Datter A/S" });
      const leaf = await createOrganization(db, u, { name: "Datterdatter A/S" });
      await actAs(db, u);
      await db.query("update public.organizations set parent_organization_id = $1 where id = $2", [top, mid]);
      await db.query("update public.organizations set parent_organization_id = $1 where id = $2", [mid, leaf]);
      const { rows } = await db.query(
        "select name, parent_name, group_root_id, child_count from public.organization_overview where id = any($1) order by name",
        [[top, mid, leaf]],
      );
      expect(rows).toEqual([
        { name: "Datter A/S", parent_name: "Holding A/S", group_root_id: top, child_count: 1 },
        { name: "Datterdatter A/S", parent_name: "Datter A/S", group_root_id: top, child_count: 0 },
        { name: "Holding A/S", parent_name: null, group_root_id: top, child_count: 1 },
      ]);
    }));

  it("refuses a company as its own parent, directly or through a subsidiary", () =>
    inTransaction(async (db) => {
      const u = await createUser(db, "sales");
      const a = await createOrganization(db, u, { name: "A" });
      const b = await createOrganization(db, u, { name: "B" });
      await actAs(db, u);
      await expectError(db, () => db.query("update public.organizations set parent_organization_id = id where id = $1", [a]), /moderselskab for sig selv/);
      await db.query("update public.organizations set parent_organization_id = $1 where id = $2", [a, b]);
      await expectError(db, () => db.query("update public.organizations set parent_organization_id = $1 where id = $2", [b, a]),
        /moderselskab for sig selv/);
    }));

  it("subsidiaries stay when the parent is permanently deleted (link is removed)", () =>
    inTransaction(async (db) => {
      const u = await createUser(db, "sales");
      const a = await createOrganization(db, u, { name: "A" });
      const b = await createOrganization(db, u, { name: "B" });
      await db.query("update public.organizations set parent_organization_id = $1 where id = $2", [a, b]);
      await actAsSystem(db);
      await db.query("delete from public.organizations where id = $1", [a]);
      const { rows } = await db.query("select parent_organization_id from public.organizations where id = $1", [b]);
      expect(rows[0].parent_organization_id).toBeNull();
    }));
});

describe("Business Central link", () => {
  it("a BC customer number can only belong to one (not deleted) customer", () =>
    inTransaction(async (db) => {
      const u = await createUser(db, "sales");
      const a = await createOrganization(db, u, { name: "A" });
      const b = await createOrganization(db, u, { name: "B" });
      await actAs(db, u);
      await db.query("update public.organizations set bc_customer_no = '10000' where id = $1", [a]);
      await expectError(db, () => db.query("update public.organizations set bc_customer_no = '10000' where id = $1", [b]),
        /organizations_bc_customer_no_key/);
      await db.query("select public.soft_delete_record('organizations', $1)", [a]);
      await db.query("update public.organizations set bc_customer_no = '10000' where id = $1", [b]);
    }));

  it("only admins can read the sync log, and nobody can write it from the app", () =>
    inTransaction(async (db) => {
      const admin = await createUser(db, "admin");
      const sales = await createUser(db, "sales");
      await actAsSystem(db);
      await db.query("delete from public.erp_sync_runs");
      await db.query("insert into public.erp_sync_runs (mode, status) values ('live', 'succeeded')");
      await actAs(db, sales);
      expect((await db.query("select * from public.erp_sync_runs")).rowCount).toBe(0);
      await expectError(db, () => db.query("insert into public.erp_sync_runs (mode) values ('live')"), /permission denied|row-level security/);
      await actAs(db, admin, "aal2");
      expect((await db.query("select * from public.erp_sync_runs")).rowCount).toBe(1);
      await expectError(db, () => db.query("insert into public.erp_sync_runs (mode) values ('live')"), /permission denied|row-level security/);
    }));
});
