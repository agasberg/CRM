/**
 * Excel export of customer history: the change log for chosen customers (admin only).
 */
import { afterAll, describe, expect, it } from "vitest";
import { actAs, closePool, createOrganization, createUser, inTransaction, logVisit } from "./helpers";

afterAll(closePool);

describe("customer_history_audit", () => {
  it("finds changes on the customer and on everything belonging to it, within the period", async () => {
    await inTransaction(async (db) => {
      const admin = await createUser(db, "admin");
      const org = await createOrganization(db, admin, { name: "Historik A/S" });
      const other = await createOrganization(db, admin, { name: "Anden A/S" });
      const visit = await logVisit(db, org, admin, "2026-06-01");
      await db.query("insert into public.contacts (organization_id, full_name, created_by) values ($1, 'Ole Hansen', $2)", [org, admin]);
      await db.query("update public.organizations set customer_class = 'B' where id = $1", [org]);
      await db.query("update public.organizations set customer_class = 'C' where id = $1", [other]);
      // An old entry outside the period
      await db.query("update public.audit_log set occurred_at = '2020-01-01' where table_name = 'interactions' and record_id = $1", [visit]);

      await actAs(db, admin);
      const { rows } = await db.query(
        "select table_name, action, organization_id, changes from public.customer_history_audit($1, current_date - 30, current_date)", [[org]]);
      expect(rows.every((r) => r.organization_id === org)).toBe(true);
      expect(rows.map((r) => `${r.table_name}:${r.action}`).sort()).toEqual(["contacts:insert", "organizations:insert", "organizations:update"]);
      expect(rows.find((r) => r.action === "update").changes.customer_class).toEqual({ old: "A", new: "B" });

      const all = await db.query("select count(*)::int as n from public.customer_history_audit($1, '2019-01-01', current_date)", [[org, other]]);
      expect(all.rows[0].n).toBe(6);
    });
  });

  it("is for administrators only", async () => {
    await inTransaction(async (db) => {
      const admin = await createUser(db, "admin");
      const sales = await createUser(db, "sales");
      const org = await createOrganization(db, admin);
      await actAs(db, sales);
      await expect(db.query("select * from public.customer_history_audit($1, current_date - 30, current_date)", [[org]]))
        .rejects.toThrow(/Kun administratorer/);
    });
  });
});
