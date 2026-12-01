/** GDPR functions, nightly maintenance and general security checks of the schema. */
import { afterAll, describe, expect, it } from "vitest";
import { actAs, actAsSystem, closePool, createOrganization, createUser, inTransaction, type Db } from "./helpers";

afterAll(closePool);

async function contact(db: Db, org: string) {
  const { rows } = await db.query(
    "insert into public.contacts (organization_id, full_name, email, phone, notes) values ($1, 'Peter Jansen', 'peter@kunde.example', '+45 12345678', 'Privat note') returning id",
    [org],
  );
  return rows[0].id as string;
}

describe("anonymising a contact person", () => {
  it("removes personal data from the contact and the change log, keeps the timeline", () =>
    inTransaction(async (db) => {
      const seller = await createUser(db, "sales");
      const org = await createOrganization(db, seller);
      await actAs(db, seller);
      const c = await contact(db, org);
      await db.query("update public.contacts set title = 'Indkøbschef' where id = $1", [c]);
      const { rows: i } = await db.query("select public.save_interaction(null, $1, 'phone', '2026-12-01', null, 'Opkald', $2::uuid[], null) as id", [org, [c]]);
      await db.query("select public.anonymize_contact($1)", [c]);
      await actAsSystem(db);

      const { rows } = await db.query("select full_name, email, phone, notes, title, anonymized_at is not null as anon, has_left from public.contacts where id = $1", [c]);
      expect(rows[0]).toEqual({ full_name: "Anonymiseret kontakt", email: null, phone: null, notes: null, title: null, anon: true, has_left: true });
      const log = await db.query("select action, changes::text from public.audit_log where table_name = 'contacts' and record_id = $1", [c]);
      expect(log.rows.map((r) => r.changes).join(" ")).not.toMatch(/Peter|peter@|12345678|Privat|Indkøbschef/);
      expect(log.rows.map((r) => r.action)).toContain("anonymize");
      const link = await db.query("select count(*)::int n from public.interaction_contacts where interaction_id = $1", [i[0].id]);
      expect(link.rows[0].n).toBe(1);
    }));

  it("read-only users cannot anonymise", () =>
    inTransaction(async (db) => {
      const admin = await createUser(db, "admin");
      const reader = await createUser(db, "read_only");
      const org = await createOrganization(db, admin);
      const c = await contact(db, org);
      await actAs(db, reader);
      await db.query("savepoint s");
      await expect(db.query("select public.anonymize_contact($1)", [c])).rejects.toThrow(/Not allowed/);
      await db.query("rollback to savepoint s");
    }));
});

describe("deleting a contact person permanently", () => {
  it("is admin only, removes the person and links, and leaves no personal data in the log", () =>
    inTransaction(async (db) => {
      const admin = await createUser(db, "admin");
      const seller = await createUser(db, "sales");
      const org = await createOrganization(db, admin);
      await actAs(db, admin);
      const c = await contact(db, org);
      await db.query("insert into public.tasks (organization_id, contact_id, due_on, note) values ($1, $2, '2026-12-01', 'Ring')", [org, c]);
      await db.query("select public.save_interaction(null, $1, 'phone', '2026-12-01', null, null, $2::uuid[], null)", [org, [c]]);

      await actAs(db, seller);
      await db.query("savepoint s");
      await expect(db.query("select public.delete_contact_permanently($1)", [c])).rejects.toThrow(/Not allowed/);
      await db.query("rollback to savepoint s");

      await actAs(db, admin);
      await db.query("select public.delete_contact_permanently($1)", [c]);
      await actAsSystem(db);
      expect((await db.query("select count(*)::int n from public.contacts where id = $1", [c])).rows[0].n).toBe(0);
      expect((await db.query("select count(*)::int n from public.interactions where organization_id = $1", [org])).rows[0].n).toBe(1);
      const log = await db.query("select changes::text from public.audit_log where record_id = $1", [c]);
      expect(log.rows.map((r) => r.changes).join(" ")).not.toMatch(/Peter|peter@|12345678/);
    }));
});

describe("nightly maintenance", () => {
  it("empties the recycle bin after the retention period and returns file paths to delete", () =>
    inTransaction(async (db) => {
      const admin = await createUser(db, "admin");
      const org = await createOrganization(db, admin);
      const keep = await createOrganization(db, admin, { name: "Behold" });
      const { rows: d } = await db.query(
        `insert into public.documents (organization_id, file_name, storage_path, mime_type, size_bytes, upload_status)
         values ($1::uuid, 'gammel.pdf', $2, 'application/pdf', 10, 'ready'), ($1::uuid, 'halvfaerdig.pdf', $3, 'application/pdf', 10, 'pending') returning id`,
        [org, `${org}/a/gammel.pdf`, `${org}/b/halvfaerdig.pdf`],
      );
      await db.query("select set_config('app.soft_delete', 'on', true)");
      await db.query("update public.documents set deleted_at = now() - interval '40 days' where id = $1", [d[0].id]);
      // created_at is protected by a trigger; bypass triggers for this test setup only.
      await db.query("set local session_replication_role = replica");
      await db.query("update public.documents set created_at = now() - interval '2 days' where id = $1", [d[1].id]);
      await db.query("set local session_replication_role = origin");
      await db.query("update public.organizations set deleted_at = now() - interval '40 days' where id = $1", [org]);
      await db.query("update public.organizations set deleted_at = now() - interval '5 days' where id = $1", [keep]);
      await db.query("insert into public.audit_log (occurred_at, action, table_name) values (now() - interval '30 months', 'update', 'x'), (now(), 'update', 'y')");

      const { rows } = await db.query("select public.run_maintenance() as r");
      const r = rows[0].r;
      expect(r.storage_paths.sort()).toEqual([`${org}/a/gammel.pdf`, `${org}/b/halvfaerdig.pdf`].sort());
      expect(r.removed).toMatchObject({ documents: 2, organizations: 1, audit_log: 1 });
      expect((await db.query("select count(*)::int n from public.organizations where id = $1", [keep])).rows[0].n).toBe(1);
    }));

  it("cannot be run by logged-in users", () =>
    inTransaction(async (db) => {
      const admin = await createUser(db, "admin");
      await actAs(db, admin);
      await db.query("savepoint s");
      await expect(db.query("select public.run_maintenance()")).rejects.toThrow(/permission denied/);
      await db.query("rollback to savepoint s");
    }));
});

describe("schema security checks", () => {
  it("every table in the API schema has row-level security enabled", () =>
    inTransaction(async (db) => {
      const { rows } = await db.query(
        "select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity",
      );
      expect(rows).toEqual([]);
    }));

  it("every security-definer function pins its search_path", () =>
    inTransaction(async (db) => {
      const { rows } = await db.query(
        `select n.nspname || '.' || p.proname as fn from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname in ('public', 'app') and p.prosecdef
           and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) cfg where cfg like 'search_path=%')`,
      );
      expect(rows).toEqual([]);
    }));

  it("the anonymous role cannot read any table", () =>
    inTransaction(async (db) => {
      const { rows } = await db.query(
        `select table_name from information_schema.role_table_grants
         where grantee = 'anon' and table_schema = 'public' and privilege_type = 'SELECT'`,
      );
      expect(rows).toEqual([]);
    }));

  it("views use the caller's rights (security_invoker)", () =>
    inTransaction(async (db) => {
      const { rows } = await db.query(
        `select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
         where n.nspname = 'public' and c.relkind = 'v' and not coalesce(c.reloptions::text like '%security_invoker=true%', false)`,
      );
      expect(rows).toEqual([]);
    }));
});
