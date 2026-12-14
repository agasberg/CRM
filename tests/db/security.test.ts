/**
 * Access control is enforced IN THE DATABASE (row-level security),
 * so these tests act as real logged-in users, exactly like the app.
 */
import { afterAll, describe, expect, it } from "vitest";
import { actAs, actAsSystem, closePool, createOrganization, createUser, inTransaction, type Db } from "./helpers";

afterAll(closePool);

async function count(db: Db, sql: string, params: unknown[] = []) {
  const { rows } = await db.query(sql, params);
  return Number(rows[0].n);
}

async function expectDenied(run: () => Promise<unknown>, db: Db) {
  // The savepoint must exist BEFORE the failing statement runs.
  await db.query("savepoint sp");
  await expect(run()).rejects.toThrow();
  await db.query("rollback to savepoint sp");
}

describe("roles", () => {
  it("anonymous visitors see nothing", () =>
    inTransaction(async (db) => {
      const admin = await createUser(db, "admin");
      await createOrganization(db, admin);
      await actAs(db, null);
      await expectDenied(() => db.query("select * from public.organizations"), db);
    }));

  it("read-only users can read but not write", () =>
    inTransaction(async (db) => {
      const admin = await createUser(db, "admin");
      const reader = await createUser(db, "read_only");
      await createOrganization(db, admin);
      await actAs(db, reader);
      expect(await count(db, "select count(*) n from public.organizations")).toBe(1);
      await expectDenied(() => db.query("insert into public.organizations (name, account_manager_id) values ('X', $1)", [reader]),
        db,
      );
      const { rowCount } = await db.query("update public.organizations set name = 'Ændret'");
      expect(rowCount).toBe(0);
    }));

  it("sales users can create and edit customers", () =>
    inTransaction(async (db) => {
      const seller = await createUser(db, "sales");
      await actAs(db, seller);
      const { rows } = await db.query(
        "insert into public.organizations (name, account_manager_id) values ('Ny kunde', $1) returning id, created_by",
        [seller],
      );
      expect(rows[0].created_by).toBe(seller);
      const { rowCount } = await db.query("update public.organizations set city = 'Vejle' where id = $1", [rows[0].id]);
      expect(rowCount).toBe(1);
    }));

  it("deactivated users lose all access", () =>
    inTransaction(async (db) => {
      const admin = await createUser(db, "admin");
      await createOrganization(db, admin);
      await db.query("update public.app_users set is_active = false where id = $1", [admin]);
      await actAs(db, admin);
      expect(await count(db, "select count(*) n from public.organizations")).toBe(0);
    }));

  it("users cannot change their own role", () =>
    inTransaction(async (db) => {
      const seller = await createUser(db, "sales");
      await actAs(db, seller);
      const { rowCount } = await db.query("update public.app_users set role = 'admin' where id = $1", [seller]);
      expect(rowCount).toBe(0);
    }));

  it("only admins can change settings and read the change log", () =>
    inTransaction(async (db) => {
      const admin = await createUser(db, "admin");
      const seller = await createUser(db, "sales");
      await actAs(db, seller);
      expect((await db.query("update public.settings set due_soon_days = 10")).rowCount).toBe(0);
      expect(await count(db, "select count(*) n from public.audit_log")).toBe(0);
      await actAs(db, admin);
      expect((await db.query("update public.settings set due_soon_days = 10")).rowCount).toBe(1);
      expect(await count(db, "select count(*) n from public.audit_log")).toBeGreaterThan(0);
    }));
});

describe("two-factor authentication", () => {
  it("blocks data access until the app code has been entered", () =>
    inTransaction(async (db) => {
      const admin = await createUser(db, "admin");
      await createOrganization(db, admin);
      await actAs(db, admin, "aal1");
      expect(await count(db, "select count(*) n from public.organizations")).toBe(0);
      await actAs(db, admin, "aal2");
      expect(await count(db, "select count(*) n from public.organizations")).toBe(1);
    }));

  it("gives no access to a user who has not set up an authenticator app", () =>
    inTransaction(async (db) => {
      const admin = await createUser(db, "admin");
      const newcomer = await createUser(db, "sales", "Ny sælger", { twoFactor: false });
      await createOrganization(db, admin);
      await actAs(db, newcomer, "aal2");
      expect(await count(db, "select count(*) n from public.organizations")).toBe(0);
      await actAs(db, newcomer, "aal1");
      expect(await count(db, "select count(*) n from public.organizations")).toBe(0);
    }));

  it("remembers the app code for 30 days, then asks again", () =>
    inTransaction(async (db) => {
      const seller = await createUser(db, "sales");
      await createOrganization(db, seller);
      await actAs(db, seller, { daysAgo: 29 });
      expect(await count(db, "select count(*) n from public.organizations")).toBe(1);
      await actAs(db, seller, { daysAgo: 31 });
      expect(await count(db, "select count(*) n from public.organizations")).toBe(0);
      await actAsSystem(db);
      expect(await count(db, "select app.two_factor_days() n")).toBe(30);
    }));

  it("lets an admin reset another user's 2FA, which ends their access at once", () =>
    inTransaction(async (db) => {
      const admin = await createUser(db, "admin");
      const seller = await createUser(db, "sales");
      await createOrganization(db, seller);

      await actAs(db, seller);
      await expectDenied(() => db.query("select public.admin_reset_two_factor($1)", [admin]), db);
      await actAs(db, admin);
      await db.query("savepoint own");
      await expect(db.query("select public.admin_reset_two_factor($1)", [admin])).rejects.toThrow(/egen 2FA/);
      await db.query("rollback to savepoint own");
      await db.query("select public.admin_reset_two_factor($1)", [seller]);

      await actAs(db, seller);
      expect(await count(db, "select count(*) n from public.organizations")).toBe(0);
      await actAsSystem(db);
      expect(await count(db, "select count(*) n from auth.mfa_factors where user_id = $1", [seller])).toBe(0);
      expect(
        await count(db, "select count(*) n from public.audit_log where action = 'reset_two_factor' and record_id = $1", [seller]),
      ).toBe(1);
    }));
});

describe("soft delete", () => {
  it("cannot be done by setting deleted_at directly", () =>
    inTransaction(async (db) => {
      const admin = await createUser(db, "admin");
      const org = await createOrganization(db, admin);
      await actAs(db, admin);
      await expectDenied(() => db.query("update public.organizations set deleted_at = now() where id = $1", [org]), db);
    }));

  it("hides deleted customers from sales users but not from admins", () =>
    inTransaction(async (db) => {
      const admin = await createUser(db, "admin");
      const seller = await createUser(db, "sales");
      const org = await createOrganization(db, seller);
      await actAs(db, seller);
      await db.query("select public.soft_delete_record('organizations', $1)", [org]);
      expect(await count(db, "select count(*) n from public.organizations")).toBe(0);
      expect(await count(db, "select count(*) n from public.organization_overview")).toBe(0);
      await actAs(db, admin);
      expect(await count(db, "select count(*) n from public.organizations where deleted_at is not null")).toBe(1);
      await db.query("select public.restore_record('organizations', $1)", [org]);
      await actAs(db, seller);
      expect(await count(db, "select count(*) n from public.organizations")).toBe(1);
    }));

  it("sales users can only delete their own customers", () =>
    inTransaction(async (db) => {
      const admin = await createUser(db, "admin");
      const seller = await createUser(db, "sales");
      const othersOrg = await createOrganization(db, admin);
      await actAs(db, seller);
      await expectDenied(() => db.query("select public.soft_delete_record('organizations', $1)", [othersOrg]), db);
      await actAs(db, admin);
      await db.query("select public.soft_delete_record('organizations', $1)", [othersOrg]);
    }));

  it("read-only users cannot delete", () =>
    inTransaction(async (db) => {
      const admin = await createUser(db, "admin");
      const reader = await createUser(db, "read_only");
      const org = await createOrganization(db, admin);
      await actAs(db, reader);
      await expectDenied(() => db.query("select public.soft_delete_record('organizations', $1)", [org]), db);
    }));
});

describe("audit fields and change log", () => {
  it("fills created/updated by automatically and cannot be forged", () =>
    inTransaction(async (db) => {
      const admin = await createUser(db, "admin");
      const seller = await createUser(db, "sales");
      await actAs(db, seller);
      const { rows } = await db.query(
        "insert into public.organizations (name, account_manager_id, created_by) values ('X', $1, $2) returning id, created_by",
        [seller, admin],
      );
      expect(rows[0].created_by).toBe(seller);
      await actAs(db, admin);
      const upd = await db.query(
        "update public.organizations set city = 'Aalborg', created_by = $2 where id = $1 returning created_by, updated_by",
        [rows[0].id, admin],
      );
      expect(upd.rows[0]).toEqual({ created_by: seller, updated_by: admin });
    }));

  it("records who changed which field", () =>
    inTransaction(async (db) => {
      const admin = await createUser(db, "admin");
      await actAs(db, admin);
      const { rows } = await db.query(
        "insert into public.organizations (name, account_manager_id, city) values ('Log A/S', $1, 'Vejle') returning id",
        [admin],
      );
      await db.query("update public.organizations set city = 'Horsens' where id = $1", [rows[0].id]);
      await actAsSystem(db);
      const log = await db.query(
        "select action, user_id, changes from public.audit_log where record_id = $1 order by id",
        [rows[0].id],
      );
      expect(log.rows.map((r) => r.action)).toEqual(["insert", "update"]);
      expect(log.rows[1].user_id).toBe(admin);
      expect(log.rows[1].changes).toEqual({ city: { old: "Vejle", new: "Horsens" } });
    }));
});

describe("data rules", () => {
  it("CVR must be 8 digits and unique among active customers", () =>
    inTransaction(async (db) => {
      const admin = await createUser(db, "admin");
      await createOrganization(db, admin, { registration_number: "12345678" });
      await expectDenied(() => createOrganization(db, admin, { registration_number: "1234" }), db);
      await expectDenied(() => createOrganization(db, admin, { registration_number: "12345678" }), db);
    }));

  it("only one primary contact per customer", () =>
    inTransaction(async (db) => {
      const admin = await createUser(db, "admin");
      const org = await createOrganization(db, admin);
      await actAs(db, admin);
      await db.query("insert into public.contacts (organization_id, full_name, is_primary) values ($1, 'A', true)", [org]);
      await db.query("insert into public.contacts (organization_id, full_name, is_primary) values ($1, 'B', true)", [org]);
      const { rows } = await db.query("select full_name from public.contacts where organization_id = $1 and is_primary", [org]);
      expect(rows).toEqual([{ full_name: "B" }]);
    }));
});
