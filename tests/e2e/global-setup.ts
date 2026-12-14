/**
 * Runs once before the click-through tests.
 * Everyone must log in with an app code, so the demo users get a fresh
 * authenticator app whose secret the tests know (tests/e2e/.auth/totp.json).
 * Only for the local test database: uses the secret key from .env.local.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { totpCode } from "../totp";
import { TEST_USERS, TOTP_FILE } from "./two-factor";

export default async function globalSetup() {
  config({ path: ".env.local", quiet: true });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const publishable = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
  const secret = process.env.SUPABASE_SECRET_KEY!;
  if (!url?.includes("127.0.0.1") && !url?.includes("localhost")) {
    throw new Error("The click-through tests only run against the local database.");
  }
  const admin = createClient(url, secret, { auth: { persistSession: false } });
  const secrets: Record<string, string> = {};

  for (const { email, password } of TEST_USERS) {
    const user = createClient(url, publishable, { auth: { persistSession: false } });
    const { data: login, error } = await user.auth.signInWithPassword({ email, password });
    if (error || !login.user) throw new Error(`Could not log in as ${email}: ${error?.message}. Run npm run db:seed-dev.`);
    const { data: factors } = await admin.auth.admin.mfa.listFactors({ userId: login.user.id });
    for (const f of factors?.factors ?? []) await admin.auth.admin.mfa.deleteFactor({ userId: login.user.id, id: f.id });

    const { data: enrolled, error: enrollError } = await user.auth.mfa.enroll({ factorType: "totp", friendlyName: "E2E" });
    if (enrollError || !enrolled) throw new Error(`Could not set up 2FA for ${email}: ${enrollError?.message}`);
    const { error: verifyError } = await user.auth.mfa.challengeAndVerify({
      factorId: enrolled.id,
      code: totpCode(enrolled.totp.secret),
    });
    if (verifyError) throw new Error(`Could not verify 2FA for ${email}: ${verifyError.message}`);
    secrets[email] = enrolled.totp.secret;
  }

  mkdirSync(path.dirname(TOTP_FILE), { recursive: true });
  writeFileSync(TOTP_FILE, JSON.stringify(secrets, null, 2));
}
