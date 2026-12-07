/**
 * Fase 7: a planned visit must not hide that a customer is overdue,
 * and the customer list search also finds text in the timeline.
 */
import { afterAll, describe, expect, it } from "vitest";
import { actAs, closePool, createOrganization, createUser, inTransaction, logVisit } from "./helpers";

afterAll(closePool);

describe("planned visit later than the class requires", () => {
  it("counts as overdue once the class due date has passed, and is flagged", () =>
    inTransaction(async (db) => {
      const u = await createUser(db, "sales");
      const org = await createOrganization(db, u, { customer_class: "A" });
      // Last physical visit 5 months ago: class A (3 months) was due 2 months ago.
      const { rows: d } = await db.query(
        "select (app.today() - interval '5 months')::date as last, (app.today() + 20)::date as planned, (app.today() - interval '2 months')::date as due",
      );
      await logVisit(db, org, u, d[0].last);
      await db.query("insert into public.planned_visits (organization_id, planned_on, responsible_id, created_by) values ($1, $2, $3, $3)", [org, d[0].planned, u]);
      await actAs(db, u);
      const { rows } = await db.query(
        "select visit_state, next_visit_on, next_visit_source, due_by_class_on, planned_after_due from public.organization_overview where id = $1",
        [org],
      );
      expect(rows[0]).toMatchObject({
        visit_state: "overdue", next_visit_on: d[0].planned, next_visit_source: "planned", due_by_class_on: d[0].due, planned_after_due: true,
      });
    }));

  it("a planned visit before the class due date is fine", () =>
    inTransaction(async (db) => {
      const u = await createUser(db, "sales");
      const org = await createOrganization(db, u, { customer_class: "C" });
      const { rows: d } = await db.query("select (app.today() - 30)::date as last, (app.today() + 60)::date as planned");
      await logVisit(db, org, u, d[0].last);
      await db.query("insert into public.planned_visits (organization_id, planned_on, responsible_id, created_by) values ($1, $2, $3, $3)", [org, d[0].planned, u]);
      await actAs(db, u);
      const { rows } = await db.query("select visit_state, planned_after_due from public.organization_overview where id = $1", [org]);
      expect(rows[0].planned_after_due).toBe(false);
      expect(rows[0].visit_state).not.toBe("overdue");
    }));
});

describe("timeline search text", () => {
  it("contains subjects and minutes, lower-cased, without deleted entries", () =>
    inTransaction(async (db) => {
      const u = await createUser(db, "sales");
      const org = await createOrganization(db, u, { name: "Søgetest ApS" });
      await db.query(
        `insert into public.interactions (organization_id, type, occurred_on, subject, summary, owner_id, created_by) values
         ($1, 'note', app.today(), 'Prøvelevering', 'Kunden vil have SPÅNPLADER i januar', $2, $2),
         ($1, 'note', app.today(), 'Slettet', 'hemmeligt ord', $2, $2)`,
        [org, u],
      );
      await actAs(db, u);
      const del = await db.query("select id from public.interactions where organization_id = $1 and subject = 'Slettet'", [org]);
      await db.query("select public.soft_delete_record('interactions', $1)", [del.rows[0].id]);
      const hit = await db.query("select id from public.organization_overview where timeline_text ilike $1", ["%spånplader%"]);
      expect(hit.rows.map((r) => r.id)).toContain(org);
      const miss = await db.query("select id from public.organization_overview where timeline_text ilike $1", ["%hemmeligt%"]);
      expect(miss.rows.map((r) => r.id)).not.toContain(org);
    }));
});
