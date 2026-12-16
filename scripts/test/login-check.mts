/** Test helper: can the demo admin still log in (after a restore)? */
import { config } from "dotenv";
config({ path: ".env.local", quiet: true });
import { createClient } from "@supabase/supabase-js";
const s = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
const { error } = await s.auth.signInWithPassword({ email: "admin@example.com", password: "Admin12345" });
const { count } = await s.from("organizations").select("id", { count: "exact", head: true });
console.log(error ? `Login fejlede: ${error.message}` : `Login virker efter gendannelse. Uden 2FA-kode ses ${count} kunder (skal være 0).`);
if (error) process.exit(1);
