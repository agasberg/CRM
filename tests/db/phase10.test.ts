/**
 * Fase 10: invitations, user administration and handover.
 */
import { createHash, randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { actAs, actAsSystem, closePool, createOrganization, createUser, inTransaction, type Db } from "./helpers";

afterAll(closePool);

async function expectError(db: Db, run: () => Promise<unknown>, pattern: RegExp) {
  await db.query("savepoint sp");
  await expect(run()).rejects.toThrow(pattern);
  await db.query("rollback to savepoint sp");
}

const sha = (s: string) => createHash("sha256").update(s).digest("hex");

/** What Supabase does when someone creates a login on the "Opret konto" page. */
async function signUp(db: Db, email: string, token?: string) {
  const id = randomUUID();
  await db.query(
    `insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
     values ($1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', $2,
             '{"provider":"email","providers":["email"]}', $3, now(), now())`,
    [id, email, JSON.stringify(token ? { invite_token: token } : {})],
  );
  return id;
}

describe("invitations", () => {
  it("only an invited e-mail with the right link can create a login, once", () =>
    inTransaction(async (db) => {
      const admin = await createUser(db, "admin");
      const email = `ny-${randomUUID()}@firma.example`;
      await actAs(db, admin, "aal2");
      await db.query("insert into public.user_invitations (email, full_name, role, token_hash) values ($1, 'Ny Kollega', 'read_only', $2)",
        [email.toUpperCase(), sha("hemmelig")]);

      await actAs(db, null);
      expect((await db.query("select email, full_name, role from public.invitation_info('hemmelig')")).rows)
        .toEqual([{ email, full_name: "Ny Kollega", role: "read_only" }]);
      expect((await db.query("select * from public.invitation_info('forkert')")).rowCount).toBe(0);

      await actAsSystem(db);
      await expectError(db, () => signUp(db, `x-${randomUUID()}@firma.example`), /kræver en invitation/);
      await expectError(db, () => signUp(db, email, "forkert"), /ugyldig, udløbet/);
      await expectError(db, () => signUp(db, `anden-${randomUUID()}@firma.example`, "hemmelig"), /ugyldig, udløbet/);

      const id = await signUp(db, email, "hemmelig");
      const { rows } = await db.query("select full_name, role, email from public.app_users where id = $1", [id]);
      expect(rows[0]).toEqual({ full_name: "Ny Kollega", role: "read_only", email });
      const meta = await db.query("select raw_user_meta_data from auth.users where id = $1", [id]);
      expect(meta.rows[0].raw_user_meta_data.invite_token).toBeUndefined();
      const inv = await db.query("select accepted_at is not null as used, accepted_user_id from public.user_invitations where lower(email) = $1", [email]);
      expect(inv.rows[0]).toEqual({ used: true, accepted_user_id: id });

      await expectError(db, () => signUp(db, `igen-${email}`, "hemmelig"), /ugyldig, udløbet/);
    }));

  it("only admins can see and create invitations, and not for existing users", () =>
    inTransaction(async (db) => {
      const admin = await createUser(db, "admin");
      const sales = await createUser(db, "sales");
      await actAs(db, sales);
      await expectError(db, () => db.query("insert into public.user_invitations (email, full_name, token_hash) values ('a@b.dk', 'A', 'x')"),
        /row-level security/);
      await actAs(db, admin, "aal2");
      await expectError(db, () => db.query("insert into public.user_invitations (email, full_name, token_hash) values ($1, 'Dobbelt', 'x')",
        [`${sales}@TEST.local`]), /allerede en bruger/);
    }));
});

describe("user administration", () => {
  it("there is always at least one active administrator", () =>
    inTransaction(async (db) => {
      const admin = await createUser(db, "admin");
      const second = await createUser(db, "sales");
      await db.query("update public.app_users set is_active = false where role = 'admin' and id <> $1", [admin]);
      await actAs(db, admin, "aal2");
      await expectError(db, () => db.query("update public.app_users set role = 'sales' where id = $1", [admin]), /mindst én aktiv administrator/);
      await expectError(db, () => db.query("update public.app_users set is_active = false where id = $1", [admin]), /mindst én aktiv administrator/);
      await db.query("update public.app_users set role = 'admin' where id = $1", [second]);
      await db.query("update public.app_users set role = 'sales' where id = $1", [admin]); // now allowed
    }));

  it("admins can change name, role and active state, but not e-mail", () =>
    inTransaction(async (db) => {
      const admin = await createUser(db, "admin");
      const u = await createUser(db, "sales");
      await actAs(db, admin, "aal2");
      await db.query("update public.app_users set full_name = 'Nyt Navn', role = 'read_only', is_active = false where id = $1", [u]);
      await expectError(db, () => db.query("update public.app_users set email = 'x@y.dk' where id = $1", [u]), /permission denied/);
      const list = await db.query("select full_name, role, is_active, has_two_factor from public.admin_user_overview() where id = $1", [u]);
      expect(list.rows[0]).toEqual({ full_name: "Nyt Navn", role: "read_only", is_active: false, has_two_factor: false });
      await actAs(db, u);
      expect((await db.query("select * from public.admin_user_overview()")).rowCount).toBe(0);
    }));

  it("hands customers and open work over to a colleague", () =>
    inTransaction(async (db) => {
      const admin = await createUser(db, "admin");
      const from = await createUser(db, "sales", "Fratrådt");
      const to = await createUser(db, "sales", "Overtager");
      const ro = await createUser(db, "read_only");
      const org = await createOrganization(db, from, { name: "Kunde" });
      await actAsSystem(db);
      await db.query("update public.organizations set account_manager_id = $1 where id = $2", [from, org]);
      await db.query("insert into public.tasks (organization_id, due_on, note, owner_id) values ($1, current_date, 'Ring', $2)", [org, from]);
      await db.query("insert into public.tasks (organization_id, due_on, note, owner_id, completed_at) values ($1, current_date, 'Done', $2, now())", [org, from]);
      await db.query("insert into public.sales_cases (organization_id, title, owner_id) values ($1, 'Lead', $2)", [org, from]);
      await db.query("insert into public.planned_visits (organization_id, planned_on, responsible_id) values ($1, current_date + 10, $2)", [org, from]);

      await actAs(db, from);
      await expectError(db, () => db.query("select public.transfer_responsibility($1, $2)", [from, to]), /Kun administratorer/);
      await actAs(db, admin, "aal2");
      await expectError(db, () => db.query("select public.transfer_responsibility($1, $2)", [from, ro]), /aktiv bruger, der må redigere/);
      const { rows } = await db.query("select public.transfer_responsibility($1, $2) as r", [from, to]);
      expect(rows[0].r).toEqual({ customers: 1, tasks: 1, sales_cases: 1, planned_visits: 1 });
      const left = await db.query("select count(*)::int as n from public.tasks where owner_id = $1", [from]);
      expect(left.rows[0].n).toBe(1); // the completed reminder stays with its owner
    }));
});
