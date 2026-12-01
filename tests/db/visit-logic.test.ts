/**
 * Visit rules (see supabase/migrations/*_visit_logic_and_views.sql):
 * next visit = last PHYSICAL visit + class interval in calendar months,
 * a planned visit replaces the calculated date, only active customers get
 * automatic visits, and overdue = date has passed.
 */
import { afterAll, describe, expect, it } from "vitest";
import { actAs, actAsSystem, closePool, createOrganization, createUser, inTransaction, logVisit, type Db } from "./helpers";

afterAll(closePool);

async function nextVisit(db: Db, status: string, cls: string, last: string | null, planned: string | null, policy = "follow_class") {
  const { rows } = await db.query(
    "select next_visit_on, next_visit_source from app.next_visit($1, $2, $5, $3, $4, 3, 6, 12)",
    [status, cls, last, planned, policy],
  );
  return rows[0] as { next_visit_on: string | null; next_visit_source: string };
}

async function state(db: Db, next: string | null, source: string, today: string, soonDays = 30) {
  const { rows } = await db.query("select app.visit_state($1, $2, $3, $4) as s", [next, source, today, soonDays]);
  return rows[0].s as string;
}

async function status(db: Db, orgId: string) {
  const { rows } = await db.query("select * from public.organization_visit_status where organization_id = $1", [orgId]);
  return rows[0];
}

describe("next visit date (pure rule)", () => {
  it("adds the class interval in calendar months", () =>
    inTransaction(async (db) => {
      expect(await nextVisit(db, "active", "A", "2026-03-15", null)).toEqual({ next_visit_on: "2026-06-15", next_visit_source: "calculated" });
      expect((await nextVisit(db, "active", "B", "2026-03-15", null)).next_visit_on).toBe("2026-09-15");
      expect((await nextVisit(db, "active", "C", "2026-03-15", null)).next_visit_on).toBe("2027-03-15");
    }));

  it("clamps to the last day of a shorter month (31 Jan + 1 month = end of Feb)", () =>
    inTransaction(async (db) => {
      const { rows } = await db.query("select (date '2027-01-31' + make_interval(months => 1))::date as d");
      expect(rows[0].d).toBe("2027-02-28");
      expect((await nextVisit(db, "active", "A", "2026-11-30", null)).next_visit_on).toBe("2027-02-28");
      expect((await nextVisit(db, "active", "A", "2026-08-31", null)).next_visit_on).toBe("2026-11-30");
    }));

  it("handles leap years", () =>
    inTransaction(async (db) => {
      expect((await nextVisit(db, "active", "A", "2027-11-30", null)).next_visit_on).toBe("2028-02-29");
      expect((await nextVisit(db, "active", "C", "2028-02-29", null)).next_visit_on).toBe("2029-02-28");
      expect((await nextVisit(db, "active", "B", "2027-08-31", null)).next_visit_on).toBe("2028-02-29");
    }));

  it("crosses year boundaries", () =>
    inTransaction(async (db) => {
      expect((await nextVisit(db, "active", "A", "2026-11-15", null)).next_visit_on).toBe("2027-02-15");
      expect((await nextVisit(db, "active", "B", "2026-12-31", null)).next_visit_on).toBe("2027-06-30");
    }));

  it("marks active customers without any visit as never visited", () =>
    inTransaction(async (db) => {
      expect(await nextVisit(db, "active", "A", null, null)).toEqual({ next_visit_on: null, next_visit_source: "never_visited" });
    }));

  it("gives prospects and inactive customers no automatic visit", () =>
    inTransaction(async (db) => {
      expect(await nextVisit(db, "prospect", "A", "2026-01-01", null)).toEqual({ next_visit_on: null, next_visit_source: "none" });
      expect(await nextVisit(db, "inactive", "A", null, null)).toEqual({ next_visit_on: null, next_visit_source: "none" });
    }));

  it("lets a planned visit replace the calculated date, also for non-active customers", () =>
    inTransaction(async (db) => {
      expect(await nextVisit(db, "active", "A", "2026-01-01", "2026-05-20")).toEqual({ next_visit_on: "2026-05-20", next_visit_source: "planned" });
      expect(await nextVisit(db, "active", "A", null, "2026-05-20")).toEqual({ next_visit_on: "2026-05-20", next_visit_source: "planned" });
      expect(await nextVisit(db, "prospect", "C", null, "2026-05-20")).toEqual({ next_visit_on: "2026-05-20", next_visit_source: "planned" });
    }));
});

describe("visit state (overdue / due soon / ok)", () => {
  it("is overdue only when the date has passed", () =>
    inTransaction(async (db) => {
      expect(await state(db, "2026-11-25", "calculated", "2026-11-26")).toBe("overdue");
      expect(await state(db, "2026-11-26", "calculated", "2026-11-26")).toBe("due_soon"); // due today = not yet overdue
      expect(await state(db, "2026-11-25", "planned", "2026-11-26")).toBe("overdue"); // planned dates can be overdue too
    }));

  it("is due soon within the configured number of days", () =>
    inTransaction(async (db) => {
      expect(await state(db, "2026-12-26", "calculated", "2026-11-26", 30)).toBe("due_soon");
      expect(await state(db, "2026-12-27", "calculated", "2026-11-26", 30)).toBe("ok");
    }));

  it("reports never visited and none", () =>
    inTransaction(async (db) => {
      expect(await state(db, null, "never_visited", "2026-11-26")).toBe("never_visited");
      expect(await state(db, null, "none", "2026-11-26")).toBe("none");
    }));
});

describe("visit status view (real data)", () => {
  it("only physical visits reset the clock", () =>
    inTransaction(async (db) => {
      const user = await createUser(db, "admin");
      const org = await createOrganization(db, user, { customer_class: "A" });
      await logVisit(db, org, user, "2026-01-10");
      await logVisit(db, org, user, "2026-03-01", "phone");
      await logVisit(db, org, user, "2026-03-02", "virtual_meeting");
      await logVisit(db, org, user, "2026-03-03", "email");
      await logVisit(db, org, user, "2026-03-04", "note");
      const s = await status(db, org);
      expect(s.last_physical_visit_on).toBe("2026-01-10");
      expect(s.next_visit_on).toBe("2026-04-10");
    }));

  it("uses the most recent physical visit and ignores deleted ones", () =>
    inTransaction(async (db) => {
      const user = await createUser(db, "admin");
      const org = await createOrganization(db, user, { customer_class: "A" });
      await logVisit(db, org, user, "2026-01-10");
      const later = await logVisit(db, org, user, "2026-02-20");
      expect((await status(db, org)).next_visit_on).toBe("2026-05-20");
      await db.query("select set_config('app.soft_delete', 'on', true)");
      await db.query("update public.interactions set deleted_at = now() where id = $1", [later]);
      expect((await status(db, org)).next_visit_on).toBe("2026-04-10");
    }));

  it("recalculates when the customer class changes", () =>
    inTransaction(async (db) => {
      const user = await createUser(db, "admin");
      const org = await createOrganization(db, user, { customer_class: "C" });
      await logVisit(db, org, user, "2026-01-31");
      expect((await status(db, org)).next_visit_on).toBe("2027-01-31");
      await db.query("update public.organizations set customer_class = 'A' where id = $1", [org]);
      expect((await status(db, org)).next_visit_on).toBe("2026-04-30");
      await db.query("update public.organizations set customer_class = 'B' where id = $1", [org]);
      expect((await status(db, org)).next_visit_on).toBe("2026-07-31");
    }));

  it("shows active customers without visits as never visited, first in priority", () =>
    inTransaction(async (db) => {
      const user = await createUser(db, "admin");
      const org = await createOrganization(db, user);
      const s = await status(db, org);
      expect(s.visit_state).toBe("never_visited");
      const { rows } = await db.query("select visit_priority from public.organization_overview where id = $1", [org]);
      expect(rows[0].visit_priority).toBe(0);
    }));

  it("falls back to the calculated date when a planned visit is cancelled", () =>
    inTransaction(async (db) => {
      const user = await createUser(db, "admin");
      const org = await createOrganization(db, user, { customer_class: "B" });
      await logVisit(db, org, user, "2026-02-01");
      const { rows } = await db.query(
        `insert into public.planned_visits (organization_id, planned_on, responsible_id, created_by)
         values ($1, '2026-05-05', $2, $2) returning id`,
        [org, user],
      );
      expect(await status(db, org)).toMatchObject({ next_visit_on: "2026-05-05", next_visit_source: "planned" });
      await db.query("update public.planned_visits set status = 'cancelled' where id = $1", [rows[0].id]);
      expect(await status(db, org)).toMatchObject({ next_visit_on: "2026-08-01", next_visit_source: "calculated" });
    }));

  it("uses the earliest open planned visit and ignores completed ones", () =>
    inTransaction(async (db) => {
      const user = await createUser(db, "admin");
      const org = await createOrganization(db, user);
      await db.query(
        `insert into public.planned_visits (organization_id, planned_on, responsible_id, status, created_by) values
           ($1, '2026-04-01', $2, 'completed', $2), ($1, '2026-07-01', $2, 'planned', $2), ($1, '2026-06-01', $2, 'planned', $2)`,
        [org, user],
      );
      expect((await status(db, org)).next_visit_on).toBe("2026-06-01");
    }));

  it("uses the interval settings", () =>
    inTransaction(async (db) => {
      const user = await createUser(db, "admin");
      const org = await createOrganization(db, user, { customer_class: "A" });
      await logVisit(db, org, user, "2026-01-15");
      await db.query("update public.settings set visit_interval_a_months = 2");
      expect((await status(db, org)).next_visit_on).toBe("2026-03-15");
    }));

  it("an inactive customer with an old visit gets no automatic visit", () =>
    inTransaction(async (db) => {
      const user = await createUser(db, "admin");
      const org = await createOrganization(db, user, { status: "inactive" });
      await logVisit(db, org, user, "2020-01-01");
      expect(await status(db, org)).toMatchObject({ next_visit_on: null, visit_state: "none" });
      await actAsSystem(db);
    }));
});

describe("customers without scheduled visits (\"Ingen faste besøg\")", () => {
  it("are never overdue or never-visited, but a planned visit still counts", () =>
    inTransaction(async (db) => {
      expect(await nextVisit(db, "active", "A", "2020-01-01", null, "none")).toEqual({ next_visit_on: null, next_visit_source: "exempt" });
      expect(await nextVisit(db, "active", "A", null, null, "none")).toEqual({ next_visit_on: null, next_visit_source: "exempt" });
      expect(await nextVisit(db, "active", "A", null, "2026-12-10", "none")).toEqual({ next_visit_on: "2026-12-10", next_visit_source: "planned" });
      expect(await state(db, null, "exempt", "2026-11-26")).toBe("exempt");
    }));

  it("require a reason, and the view shows the state", () =>
    inTransaction(async (db) => {
      const user = await createUser(db, "admin");
      const org = await createOrganization(db, user);
      await db.query("savepoint s");
      await expect(db.query("update public.organizations set visit_policy = 'none' where id = $1", [org])).rejects.toThrow(/visit_exemption_reason/);
      await db.query("rollback to savepoint s");
      await db.query("update public.organizations set visit_policy = 'none', visit_exemption_reason = 'geography' where id = $1", [org]);
      const { rows } = await db.query("select visit_state, visit_priority from public.organization_overview where id = $1", [org]);
      expect(rows[0]).toEqual({ visit_state: "exempt", visit_priority: 4 });
    }));
});

describe("logging a physical visit completes the planned visit", () => {
  it("marks the chosen planned visit completed and recalculates from the logged visit", () =>
    inTransaction(async (db) => {
      const user = await createUser(db, "admin");
      const org = await createOrganization(db, user, { customer_class: "A" });
      const { rows: pv } = await db.query(
        "insert into public.planned_visits (organization_id, planned_on, responsible_id, created_by) values ($1, '2026-12-15', $2, $2) returning id",
        [org, user],
      );
      await actAs(db, user);
      const { rows } = await db.query(
        "select public.save_interaction(null, $1, 'physical_visit', '2026-12-10', null, 'Besøg', '{}', $2) as id",
        [org, pv[0].id],
      );
      await actAsSystem(db);
      const { rows: p } = await db.query("select status, completed_by_interaction_id from public.planned_visits where id = $1", [pv[0].id]);
      expect(p[0]).toEqual({ status: "completed", completed_by_interaction_id: rows[0].id });
      expect(await status(db, org)).toMatchObject({ last_physical_visit_on: "2026-12-10", next_visit_on: "2027-03-10", next_visit_source: "calculated" });
    }));

  it("leaves the planned visit open when the user unticks it, or for other interaction types", () =>
    inTransaction(async (db) => {
      const user = await createUser(db, "admin");
      const org = await createOrganization(db, user);
      const { rows: pv } = await db.query(
        "insert into public.planned_visits (organization_id, planned_on, responsible_id, created_by) values ($1, '2026-12-15', $2, $2) returning id",
        [org, user],
      );
      await actAs(db, user);
      await db.query("select public.save_interaction(null, $1, 'physical_visit', '2026-12-10', null, null, '{}', null)", [org]);
      await db.query("select public.save_interaction(null, $1, 'phone', '2026-12-11', null, null, '{}', $2)", [org, pv[0].id]);
      const { rows } = await db.query("select status from public.planned_visits where id = $1", [pv[0].id]);
      expect(rows[0].status).toBe("planned");
      expect(await status(db, org)).toMatchObject({ next_visit_on: "2026-12-15", next_visit_source: "planned" });
    }));
});

describe("last contact of any kind", () => {
  it("is shown per customer and ignores notes", () =>
    inTransaction(async (db) => {
      const user = await createUser(db, "admin");
      const org = await createOrganization(db, user);
      await logVisit(db, org, user, "2026-01-10");
      await logVisit(db, org, user, "2026-03-01", "phone");
      await logVisit(db, org, user, "2026-04-01", "note");
      const { rows } = await db.query("select last_contact_on, last_contact_type, last_physical_visit_on from public.organization_overview where id = $1", [org]);
      expect(rows[0]).toEqual({ last_contact_on: "2026-03-01", last_contact_type: "phone", last_physical_visit_on: "2026-01-10" });
    }));
});
