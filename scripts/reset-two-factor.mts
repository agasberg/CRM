/**
 * Resets two-factor login for a user who lost their phone, when no other admin
 * can do it under Brugere (for example the only admin).
 *
 *   npm run user:reset-2fa -- --email navn@firma.dk
 *
 * Removes the user's authenticator app(s) and logs them out everywhere. At the next
 * login they set up a new app. The password is unchanged.
 * Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY (in .env.local or the shell).
 */
import { config } from "dotenv";
import { parseArgs } from "node:util";
import { createClient } from "@supabase/supabase-js";

config({ path: ".env.local", quiet: true });

const { values } = parseArgs({ options: { email: { type: "string" } } });
if (!values.email) {
  console.error("Brug: npm run user:reset-2fa -- --email navn@firma.dk");
  process.exit(1);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !secret) {
  console.error("Mangler NEXT_PUBLIC_SUPABASE_URL eller SUPABASE_SECRET_KEY");
  process.exit(1);
}

const supabase = createClient(url, secret, { auth: { persistSession: false } });
const { data: user, error } = await supabase
  .from("app_users")
  .select("id, full_name")
  .ilike("email", values.email.trim())
  .maybeSingle();
if (error || !user) {
  console.error("Fandt ingen bruger med den e-mail.");
  process.exit(1);
}

const { data: factors, error: listError } = await supabase.auth.admin.mfa.listFactors({ userId: user.id });
if (listError) {
  console.error("Fejl:", listError.message);
  process.exit(1);
}
for (const factor of factors?.factors ?? []) {
  const { error: deleteError } = await supabase.auth.admin.mfa.deleteFactor({ userId: user.id, id: factor.id });
  if (deleteError) {
    console.error("Fejl:", deleteError.message);
    process.exit(1);
  }
}
await supabase.from("audit_log").insert({ action: "reset_two_factor", table_name: "app_users", record_id: user.id });
console.log(`2FA nulstillet for ${user.full_name}. Ved næste login sætter de en ny app op.`);
