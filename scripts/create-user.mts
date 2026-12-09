/**
 * Creates a login for a colleague (there is no user administration in the UI in v1).
 *
 *   npm run user:create -- --email navn@firma.dk --name "Fornavn Efternavn" --role admin
 *
 * Roles: admin | sales | read_only. A temporary password is printed once;
 * the user changes it under "Min konto".
 * Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY (in .env.local or the shell).
 */
import { config } from "dotenv";
import { randomBytes } from "node:crypto";
import { parseArgs } from "node:util";
import { createClient } from "@supabase/supabase-js";
import { createLogin, type NewLogin } from "./lib/create-login.mts";

config({ path: ".env.local", quiet: true });

const { values } = parseArgs({
  options: {
    email: { type: "string" },
    name: { type: "string" },
    role: { type: "string", default: "sales" },
    password: { type: "string" },
  },
});

if (!values.email || !values.name) {
  console.error('Brug: npm run user:create -- --email navn@firma.dk --name "Navn" --role admin|sales|read_only');
  process.exit(1);
}
if (!["admin", "sales", "read_only"].includes(values.role!)) {
  console.error("Rollen skal være admin, sales eller read_only");
  process.exit(1);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !secret) {
  console.error("Mangler NEXT_PUBLIC_SUPABASE_URL eller SUPABASE_SECRET_KEY");
  process.exit(1);
}

// Temporary password that meets the rules (upper, lower, digits, 10+ chars).
const password = values.password ?? `Tmp${randomBytes(9).toString("base64url")}7a`;

const supabase = createClient(url, secret, { auth: { persistSession: false } });
const { user, error } = await createLogin(supabase, {
  email: values.email,
  password,
  fullName: values.name,
  role: values.role as NewLogin["role"],
});
if (error || !user) {
  console.error("Fejl:", error);
  process.exit(1);
}
console.log(`Bruger oprettet: ${user.email} (${values.role})`);
if (!values.password) console.log(`Midlertidig adgangskode: ${password}`);
