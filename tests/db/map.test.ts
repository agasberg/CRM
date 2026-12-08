/**
 * Fase 13: map points for customers.
 */
import { afterAll, describe, expect, it } from "vitest";
import { actAs, actAsSystem, closePool, createOrganization, createUser, inTransaction, type Db } from "./helpers";

afterAll(closePool);

async function state(db: Db, id: string) {
  const { rows } = await db.query("select location_state, latitude, location_precision from public.organization_map where id = $1", [id]);
  return rows[0];
}

async function place(db: Db, id: string) {
  await db.query(
    `insert into public.organization_locations (organization_id, address_key, status, precision, latitude, longitude)
     select id, address_key, 'found', 'address', 56.15, 10.2 from public.organization_map where id = $1
     on conflict (organization_id) do update set address_key = excluded.address_key, status = 'found', latitude = 56.15`,
    [id],
  );
}

describe("organization_map", () => {
  it("follows the address: pending, found, pending again after a change", () =>
    inTransaction(async (db) => {
      const sales = await createUser(db, "sales");
      const org = await createOrganization(db, sales);
      expect((await state(db, org)).location_state).toBe("no_address");

      await db.query("update public.organizations set street = 'Vestergade 1', postal_code = '8000', city = 'Aarhus' where id = $1", [org]);
      expect((await state(db, org)).location_state).toBe("pending");

      await actAs(db, sales);
      await place(db, org);
      expect(await state(db, org)).toEqual({ location_state: "found", latitude: 56.15, location_precision: "address" });

      // Spaces and capitals do not count as a new address
      await actAsSystem(db);
      await db.query("update public.organizations set street = '  vestergade   1 ' where id = $1", [org]);
      expect((await state(db, org)).location_state).toBe("found");

      // A real change does, and the old point is no longer shown
      await db.query("update public.organizations set street = 'Østergade 2' where id = $1", [org]);
      expect(await state(db, org)).toEqual({ location_state: "pending", latitude: null, location_precision: null });
    }));

  it("finding a point is not a change to the customer", () =>
    inTransaction(async (db) => {
      const sales = await createUser(db, "sales");
      const org = await createOrganization(db, sales);
      await db.query("update public.organizations set city = 'Kolding' where id = $1", [org]);
      const before = (await db.query("select updated_at, (select count(*) from public.audit_log) as n from public.organizations where id = $1", [org])).rows[0];
      await actAs(db, sales);
      await place(db, org);
      await actAsSystem(db);
      const after = (await db.query("select updated_at, (select count(*) from public.audit_log) as n from public.organizations where id = $1", [org])).rows[0];
      expect(after).toEqual(before);
    }));

  it("read-only users can see points but not set them; deleted customers are left out", () =>
    inTransaction(async (db) => {
      const sales = await createUser(db, "sales");
      const ro = await createUser(db, "read_only");
      const org = await createOrganization(db, sales);
      await db.query("update public.organizations set city = 'Kolding' where id = $1", [org]);
      await actAs(db, ro);
      await db.query("savepoint sp");
      await expect(place(db, org)).rejects.toThrow(/row-level security/);
      await db.query("rollback to savepoint sp");
      expect((await state(db, org)).location_state).toBe("pending");

      await actAs(db, sales);
      await place(db, org);
      await db.query("select public.soft_delete_record('organizations', $1)", [org]);
      expect(await state(db, org)).toBeUndefined();
    }));
});
