/**
 * Helpers for database tests. Each test runs inside a transaction that is
 * rolled back afterwards, so tests never leave data behind.
 * Requires the local database: `npm run db:start`.
 */
import { randomUUID } from "node:crypto";
import pg from "pg";

export type Db = pg.PoolClient;

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres",
  max: 2,
});

// Return DATE columns as plain "YYYY-MM-DD" strings (no time zone surprises).
pg.types.setTypeParser(1082, (v) => v);

/**
 * Runs fn inside a transaction that is always rolled back.
 * Business data is emptied first (also rolled back), so tests do not depend
 * on demo data that may be in the local database.
 */
export async function inTransaction(fn: (db: Db) => Promise<void>) {
  const client = await pool.connect();
  try {
    await client.query("begin");
    await client.query("truncate public.organizations, public.import_batches, public.audit_log cascade");
    await fn(client);
  } finally {
    await client.query("rollback");
    client.release();
  }
}

export async function closePool() {
  await pool.end();
}

/**
 * Creates a login + app user with the given role. Returns the user id.
 * Everyone must use two-factor login, so the user gets a verified authenticator
 * app unless twoFactor is false.
 */
export async function createUser(
  db: Db,
  role: "admin" | "sales" | "read_only",
  name = `Test ${role}`,
  { twoFactor = true }: { twoFactor?: boolean } = {},
) {
  const id = randomUUID();
  await db.query(
    `insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
     values ($1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', $2,
             jsonb_build_object('role', $3::text), jsonb_build_object('full_name', $4::text), now(), now())`,
    [id, `${id}@test.local`, role, name],
  );
  if (twoFactor) {
    await db.query(
      `insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
       values (gen_random_uuid(), $1, 'app', 'totp', 'verified', now(), now())`,
      [id],
    );
  }
  return id;
}

/**
 * How the user logged in:
 *   "aal2"  – password + app code, just now (the normal case)
 *   "aal1"  – password only, app code not entered yet
 *   { daysAgo } – password + app code, the code entered that many days ago
 */
export type Login = "aal1" | "aal2" | { daysAgo: number };

/** From now on (inside the transaction) act as this user, like the app does. */
export async function actAs(db: Db, userId: string | null, login: Login = "aal2") {
  if (userId === null) {
    await db.query("reset role; set local role anon");
    await db.query(`select set_config('request.jwt.claims', '{"role":"anon"}', true)`);
    return;
  }
  await db.query("reset role; set local role authenticated");
  const now = Math.floor(Date.now() / 1000);
  const totpAt = login === "aal1" ? null : now - (login === "aal2" ? 0 : login.daysAgo * 86_400);
  const amr = [{ method: "password", timestamp: totpAt ?? now }];
  if (totpAt !== null) amr.push({ method: "totp", timestamp: totpAt });
  await db.query(`select set_config('request.jwt.claims', $1, true)`, [
    JSON.stringify({ sub: userId, role: "authenticated", aal: totpAt === null ? "aal1" : "aal2", amr }),
  ]);
}

/** Back to the all-powerful database owner (for test setup). */
export async function actAsSystem(db: Db) {
  await db.query("reset role");
  await db.query(`select set_config('request.jwt.claims', '', true)`);
}

export async function createOrganization(
  db: Db,
  managerId: string,
  values: Partial<{ name: string; status: string; customer_class: string; registration_number: string }> = {},
) {
  const { rows } = await db.query(
    `insert into public.organizations (name, status, customer_class, account_manager_id, registration_number, created_by)
     values ($1, $2, $3, $4, $5, $4) returning id`,
    [values.name ?? "Test A/S", values.status ?? "active", values.customer_class ?? "A", managerId, values.registration_number ?? null],
  );
  return rows[0].id as string;
}

export async function logVisit(db: Db, orgId: string, userId: string, date: string, type = "physical_visit") {
  const { rows } = await db.query(
    `insert into public.interactions (organization_id, type, occurred_on, owner_id, created_by)
     values ($1, $2, $3, $4, $4) returning id`,
    [orgId, type, date, userId],
  );
  return rows[0].id as string;
}
