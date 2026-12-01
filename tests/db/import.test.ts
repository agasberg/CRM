/**
 * Import in the database: duplicate check, saving rows, rollback and permissions.
 */
import { afterAll, describe, expect, it } from "vitest";
import { normalizeCompanyName } from "@/domain/import/duplicates";
import { actAs, actAsSystem, closePool, createUser, inTransaction, type Db } from "./helpers";

afterAll(closePool);

const row = (manager: string, extra: Record<string, unknown> = {}) => ({
  name: "Houtbouw Noord B.V.",
  status: "prospect",
  customer_class: "B",
  account_manager_id: manager,
  country: "NL",
  market: "Benelux",
  registration_number: "12345678",
  wood_species: ["pine", "spruce"],
  annual_potential_m3: 1500,
  customer_turnover_amount: 12500000,
  customer_turnover_currency: "EUR",
  last_contact_on: "2026-03-15",
  last_contact_type: "physical_visit",
  comment: "Mødtes på messen",
  ...extra,
});

async function startBatch(db: Db) {
  const { rows } = await db.query("select public.create_import_batch('test.xlsx', array['Benelux'], '{}'::jsonb) as id");
  return rows[0].id as string;
}

async function importRows(db: Db, batch: string, rows: unknown[]) {
  const { rows: r } = await db.query("select public.import_organization_rows($1, $2::jsonb) as n", [batch, JSON.stringify(rows)]);
  return r[0].n as number;
}

describe("company name normalisation", () => {
  it("is the same in the database and in the app", () =>
    inTransaction(async (db) => {
      for (const name of ["Jensen Vinduer A/S", "JENSEN-VINDUER ApS", "Houtbouw Nederland B.V.", "Bois & Co S.A.", "Skånsk Trä AB", "Holzfenster Nord GmbH & Co. KG", "Møbel I/S"]) {
        const { rows } = await db.query("select app.normalize_company_name($1) as n", [name]);
        expect(rows[0].n, name).toBe(normalizeCompanyName(name));
      }
    }));
});

describe("duplicate check", () => {
  it("finds same registration number (same country), same name and similar names", () =>
    inTransaction(async (db) => {
      const admin = await createUser(db, "admin");
      await db.query(
        `insert into public.organizations (name, account_manager_id, country, registration_number) values
           ('Houtbouw Noord BV', $1, 'NL', '12345678'),
           ('Kozijnfabriek Delta B.V.', $1, 'NL', null),
           ('Andet Firma', $1, 'BE', '87654321')`,
        [admin],
      );
      await actAs(db, admin);
      const { rows } = await db.query("select * from public.find_duplicate_candidates($1::jsonb) order by row_index, match", [
        JSON.stringify([
          { i: 0, name: "Helt Nyt Navn", country: "NL", registration_number: "12345678" },
          { i: 1, name: "KOZIJNFABRIEK DELTA", country: "NL", registration_number: null },
          { i: 2, name: "Kozijnfabriek Delt", country: "NL", registration_number: null },
          { i: 3, name: "Nyt Firma", country: "NL", registration_number: "87654321" },
        ]),
      ]);
      expect(rows.map((r) => [r.row_index, r.organization_name, r.match])).toEqual([
        [0, "Houtbouw Noord BV", "registration"],
        [1, "Kozijnfabriek Delta B.V.", "name"],
        [2, "Kozijnfabriek Delta B.V.", "similar"],
      ]); // row 3: same number but another country → no match
    }));
});

describe("importing rows", () => {
  it("creates customers with all fields, the last visit and the comment", () =>
    inTransaction(async (db) => {
      const admin = await createUser(db, "admin");
      await actAs(db, admin);
      const batch = await startBatch(db);
      expect(await importRows(db, batch, [row(admin)])).toBe(1);
      const { rows: orgs } = await db.query("select * from public.organizations where import_batch_id = $1", [batch]);
      expect(orgs[0]).toMatchObject({
        name: "Houtbouw Noord B.V.", country: "NL", registration_number: "12345678", wood_species: "{pine,spruce}",
        customer_turnover_currency: "EUR", created_by: admin,
      });
      const { rows: inter } = await db.query(
        "select type, occurred_on, subject, summary, source from public.interactions where organization_id = $1 order by type",
        [orgs[0].id],
      );
      expect(inter).toMatchObject([
        { type: "physical_visit", occurred_on: "2026-03-15", source: "data_import" },
        { type: "note", subject: "Importeret kommentar", summary: "Mødtes på messen", source: "data_import" },
      ]);
      const { rows: vs } = await db.query("select last_physical_visit_on from public.organization_visit_status where organization_id = $1", [orgs[0].id]);
      expect(vs[0].last_physical_visit_on).toBe("2026-03-15");
      const { rows: b } = await db.query("select row_count, created_count from public.import_batches where id = $1", [batch]);
      expect(b[0]).toEqual({ row_count: 1, created_count: 1 });
    }));

  it("can import the last contact as 'other' so it does not reset the visit clock", () =>
    inTransaction(async (db) => {
      const admin = await createUser(db, "admin");
      await actAs(db, admin);
      const batch = await startBatch(db);
      await importRows(db, batch, [row(admin, { last_contact_type: "other", status: "active" })]);
      const { rows } = await db.query(
        "select vs.last_physical_visit_on, vs.visit_state from public.organization_visit_status vs join public.organizations o on o.id = vs.organization_id where o.import_batch_id = $1",
        [batch],
      );
      expect(rows[0]).toEqual({ last_physical_visit_on: null, visit_state: "never_visited" });
    }));

  it("rejects the whole chunk if one row breaks a rule", () =>
    inTransaction(async (db) => {
      const admin = await createUser(db, "admin");
      await actAs(db, admin);
      const batch = await startBatch(db);
      await db.query("savepoint s");
      await expect(importRows(db, batch, [row(admin), row(admin, { name: "Dansk", country: "DK", registration_number: "123" })])).rejects.toThrow();
      await db.query("rollback to savepoint s");
      const { rows } = await db.query("select count(*)::int n from public.organizations where import_batch_id = $1", [batch]);
      expect(rows[0].n).toBe(0);
    }));

  it("read-only users cannot import", () =>
    inTransaction(async (db) => {
      const reader = await createUser(db, "read_only");
      await actAs(db, reader);
      await db.query("savepoint s");
      await expect(startBatch(db)).rejects.toThrow(/Not allowed/);
      await db.query("rollback to savepoint s");
    }));
});

describe("rolling back an import", () => {
  it("removes the imported customers and their imported interactions", () =>
    inTransaction(async (db) => {
      const admin = await createUser(db, "admin");
      await actAs(db, admin);
      const batch = await startBatch(db);
      await importRows(db, batch, [row(admin), row(admin, { name: "Andet B.V.", registration_number: "11112222" })]);
      const { rows } = await db.query("select public.rollback_import($1) as r", [batch]);
      expect(rows[0].r).toMatchObject({ rolled_back: true, organizations_removed: 2 });
      await actAsSystem(db);
      const { rows: left } = await db.query(
        "select count(*) filter (where deleted_at is null)::int alive from public.organizations where import_batch_id = $1",
        [batch],
      );
      expect(left[0].alive).toBe(0);
      const { rows: inter } = await db.query("select count(*) filter (where deleted_at is null)::int alive from public.interactions where import_batch_id = $1", [batch]);
      expect(inter[0].alive).toBe(0);
      const { rows: b } = await db.query("select status from public.import_batches where id = $1", [batch]);
      expect(b[0].status).toBe("rolled_back");
    }));

  it("lists customers changed after the import and only removes them when forced", () =>
    inTransaction(async (db) => {
      const admin = await createUser(db, "admin");
      await actAs(db, admin);
      const batch = await startBatch(db);
      await importRows(db, batch, [row(admin), row(admin, { name: "Uændret B.V.", registration_number: "11112222" })]);
      const { rows: orgs } = await db.query("select id from public.organizations where import_batch_id = $1 and name like 'Houtbouw%'", [batch]);
      // A sales case added after the import counts as a change.
      await db.query("insert into public.sales_cases (title, organization_id) values ('Ny sag', $1)", [orgs[0].id]);

      const { rows: first } = await db.query("select public.rollback_import($1, false) as r", [batch]);
      expect(first[0].r.rolled_back).toBe(false);
      expect(first[0].r.changed.map((c: { name: string }) => c.name)).toEqual(["Houtbouw Noord B.V."]);

      const { rows: forced } = await db.query("select public.rollback_import($1, true) as r", [batch]);
      expect(forced[0].r).toMatchObject({ rolled_back: true, organizations_removed: 2 });
    }));

  it("only the importer or an admin may roll back", () =>
    inTransaction(async (db) => {
      const seller = await createUser(db, "sales");
      const other = await createUser(db, "sales");
      const admin = await createUser(db, "admin");
      await actAs(db, seller);
      const batch = await startBatch(db);
      await importRows(db, batch, [row(seller)]);
      await actAs(db, other);
      await db.query("savepoint s");
      await expect(db.query("select public.rollback_import($1)", [batch])).rejects.toThrow(/Not allowed/);
      await db.query("rollback to savepoint s");
      await actAs(db, admin);
      const { rows } = await db.query("select public.rollback_import($1) as r", [batch]);
      expect(rows[0].r.rolled_back).toBe(true);
    }));
});

describe("registration numbers", () => {
  it("are unique per country and only Danish ones must be 8 digits", () =>
    inTransaction(async (db) => {
      const admin = await createUser(db, "admin");
      await db.query("insert into public.organizations (name, account_manager_id, country, registration_number) values ('A', $1, 'NL', '12345678')", [admin]);
      await db.query("insert into public.organizations (name, account_manager_id, country, registration_number) values ('B', $1, 'BE', '12345678')", [admin]);
      await db.query("insert into public.organizations (name, account_manager_id, country, registration_number) values ('C', $1, 'BE', '0123456789')", [admin]);
      await db.query("savepoint s");
      await expect(db.query("insert into public.organizations (name, account_manager_id, country, registration_number) values ('D', $1, 'NL', '12345678')", [admin])).rejects.toThrow(/organizations_registration_unique/);
      await db.query("rollback to savepoint s");
      await expect(db.query("insert into public.organizations (name, account_manager_id, country, registration_number) values ('E', $1, 'DK', '0123456789')", [admin])).rejects.toThrow(/check constraint/);
    }));
});
