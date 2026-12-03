/** Phase 3 rules in the database: logging with contacts, e-mail files, reminders. */
import { afterAll, describe, expect, it } from "vitest";
import { actAs, closePool, createOrganization, createUser, inTransaction, type Db } from "./helpers";

afterAll(closePool);

async function contact(db: Db, org: string, name: string, email: string | null = null) {
  const { rows } = await db.query("insert into public.contacts (organization_id, full_name, email) values ($1, $2, $3) returning id", [org, name, email]);
  return rows[0].id as string;
}

describe("logging an interaction", () => {
  it("saves the interaction and its contacts in one go, and can edit them", () =>
    inTransaction(async (db) => {
      const admin = await createUser(db, "admin");
      const org = await createOrganization(db, admin);
      await actAs(db, admin);
      const a = await contact(db, org, "Anne");
      const b = await contact(db, org, "Bo");
      const { rows } = await db.query(
        "select public.save_interaction(null, $1, 'phone', '2026-12-01', 'Opkald', 'Aftalte møde', $2::uuid[]) as id",
        [org, [a, b]],
      );
      const id = rows[0].id;
      const links = await db.query("select contact_id from public.interaction_contacts where interaction_id = $1 order by contact_id", [id]);
      expect(links.rows.map((r) => r.contact_id).sort()).toEqual([a, b].sort());

      await db.query("select public.save_interaction($1, $2, 'physical_visit', '2026-12-02', null, 'Besøg', $3::uuid[])", [id, org, [a]]);
      const after = await db.query("select type, occurred_on, (select count(*)::int from public.interaction_contacts where interaction_id = $1) n from public.interactions where id = $1", [id]);
      expect(after.rows[0]).toEqual({ type: "physical_visit", occurred_on: "2026-12-02", n: 1 });
    }));

  it("refuses contacts from another customer", () =>
    inTransaction(async (db) => {
      const admin = await createUser(db, "admin");
      const org = await createOrganization(db, admin, { name: "A" });
      const other = await createOrganization(db, admin, { name: "B" });
      await actAs(db, admin);
      const foreign = await contact(db, other, "Fremmed");
      await db.query("savepoint s");
      await expect(db.query("select public.save_interaction(null, $1, 'phone', '2026-12-01', null, null, $2::uuid[])", [org, [foreign]]))
        .rejects.toThrow(/does not belong/);
      await db.query("rollback to savepoint s");
    }));

  it("read-only users cannot log", () =>
    inTransaction(async (db) => {
      const admin = await createUser(db, "admin");
      const reader = await createUser(db, "read_only");
      const org = await createOrganization(db, admin);
      await actAs(db, reader);
      await db.query("savepoint s");
      await expect(db.query("select public.save_interaction(null, $1, 'phone', '2026-12-01', null, null, '{}')", [org])).rejects.toThrow(/Not allowed/);
      await db.query("rollback to savepoint s");
    }));
});

describe("e-mail files", () => {
  it("creates an e-mail interaction, links the document and contacts with matching addresses", () =>
    inTransaction(async (db) => {
      const admin = await createUser(db, "admin");
      const org = await createOrganization(db, admin);
      await actAs(db, admin);
      const peter = await contact(db, org, "Peter", "peter@kunde.example");
      await contact(db, org, "Anne", "anne@kunde.example");
      const { rows: d } = await db.query(
        `insert into public.documents (organization_id, file_name, storage_path, mime_type, size_bytes, upload_status)
         values ($1::uuid, 'mail.msg', $2, 'application/vnd.ms-outlook', 100, 'ready') returning id`,
        [org, `${org}/x/mail.msg`],
      );
      const { rows } = await db.query(
        "select public.create_email_interaction($1, '2026-11-24', '2026-11-24T09:30:00Z', 'Tilbud', 'Peter <PETER@kunde.example>', 'Os', '', 'Tekst', array['PETER@kunde.example', 'salg@os.example']) as id",
        [d[0].id],
      );
      const id = rows[0].id;
      const i = await db.query("select type, source, occurred_on, subject from public.interactions where id = $1", [id]);
      expect(i.rows[0]).toEqual({ type: "email", source: "email_file", occurred_on: "2026-11-24", subject: "Tilbud" });
      const links = await db.query("select contact_id from public.interaction_contacts where interaction_id = $1", [id]);
      expect(links.rows).toEqual([{ contact_id: peter }]);
      const doc = await db.query("select interaction_id, category from public.documents where id = $1", [d[0].id]);
      expect(doc.rows[0]).toEqual({ interaction_id: id, category: "email" });
    }));

  it("e-mails do not reset the visit clock", () =>
    inTransaction(async (db) => {
      const admin = await createUser(db, "admin");
      const org = await createOrganization(db, admin);
      await actAs(db, admin);
      await db.query("select public.save_interaction(null, $1, 'email', '2026-12-01', null, null, '{}')", [org]);
      const { rows } = await db.query("select visit_state from public.organization_visit_status where organization_id = $1", [org]);
      expect(rows[0].visit_state).toBe("never_visited");
    }));
});

describe("reminders", () => {
  it("follow the same access rules: read-only cannot create, sellers delete only their own", () =>
    inTransaction(async (db) => {
      const admin = await createUser(db, "admin");
      const seller = await createUser(db, "sales");
      const reader = await createUser(db, "read_only");
      const org = await createOrganization(db, admin);

      await actAs(db, admin);
      const { rows } = await db.query("insert into public.tasks (organization_id, type, due_on, note) values ($1, 'call', '2026-12-01', 'Ring') returning id, owner_id", [org]);
      expect(rows[0].owner_id).toBe(admin);

      await actAs(db, reader);
      await db.query("savepoint s");
      await expect(db.query("insert into public.tasks (organization_id, due_on, note) values ($1, '2026-12-01', 'X')", [org])).rejects.toThrow();
      await db.query("rollback to savepoint s");

      await actAs(db, seller);
      await db.query("savepoint s2");
      await expect(db.query("select public.soft_delete_record('tasks', $1)", [rows[0].id])).rejects.toThrow(/Not allowed/);
      await db.query("rollback to savepoint s2");

      await actAs(db, admin);
      await db.query("select public.soft_delete_record('tasks', $1)", [rows[0].id]);
    }));

  it("require a note and a date", () =>
    inTransaction(async (db) => {
      const admin = await createUser(db, "admin");
      const org = await createOrganization(db, admin);
      await actAs(db, admin);
      await db.query("savepoint s");
      await expect(db.query("insert into public.tasks (organization_id, due_on, note) values ($1, '2026-12-01', '  ')", [org])).rejects.toThrow(/check constraint/);
      await db.query("rollback to savepoint s");
    }));

  it("without a customer are private: only the owner can see and change them", () =>
    inTransaction(async (db) => {
      const admin = await createUser(db, "admin");
      const seller = await createUser(db, "sales");
      const reader = await createUser(db, "read_only");

      await actAs(db, seller);
      const { rows } = await db.query(
        "insert into public.tasks (type, due_on, note) values ('reminder', '2026-12-10', 'Lav tilbud') returning id, owner_id, organization_id",
      );
      expect(rows[0]).toMatchObject({ owner_id: seller, organization_id: null });
      expect((await db.query("select id from public.tasks")).rowCount).toBe(1);

      // Nobody else sees it, not even the admin, and they cannot change it.
      for (const other of [admin, reader]) {
        await actAs(db, other);
        expect((await db.query("select id from public.tasks")).rowCount).toBe(0);
        expect((await db.query("update public.tasks set note = 'X' where id = $1", [rows[0].id])).rowCount).toBe(0);
      }

      // A private reminder cannot be created in someone else's name.
      await actAs(db, admin);
      await db.query("savepoint s");
      await expect(
        db.query("insert into public.tasks (type, due_on, note, owner_id) values ('reminder', '2026-12-10', 'X', $1)", [seller]),
      ).rejects.toThrow(/row-level security/);
      await db.query("rollback to savepoint s");

      // The owner can complete it.
      await actAs(db, seller);
      expect((await db.query("update public.tasks set completed_at = now() where id = $1", [rows[0].id])).rowCount).toBe(1);
    }));
});
