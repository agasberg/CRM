/**
 * LOCAL DEVELOPMENT ONLY: creates a demo admin and a few sample customers.
 *   npm run db:seed-dev
 * Refuses to run against anything other than a local database.
 * (Phase 2 adds a full, realistic test data set.)
 */
import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";

config({ path: ".env.local", quiet: true });

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const secret = process.env.SUPABASE_SECRET_KEY!;
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(url)) {
  console.error("seed-dev kører kun mod en lokal database.");
  process.exit(1);
}

const supabase = createClient(url, secret, { auth: { persistSession: false } });
const email = "admin@example.com";
const password = "Admin12345";

let userId: string;
const { data: created, error } = await supabase.auth.admin.createUser({
  email, password, email_confirm: true,
  user_metadata: { full_name: "Demo Salgschef" }, app_metadata: { role: "admin" },
});
if (error) {
  const { data: list } = await supabase.auth.admin.listUsers();
  userId = list.users.find((u) => u.email === email)!.id;
} else {
  userId = created.user.id;
}

const iso = (monthsAgo: number) => {
  const d = new Date();
  d.setMonth(d.getMonth() - monthsAgo);
  return d.toISOString().slice(0, 10);
};

const orgs = [
  { name: "Nordvind Vinduer A/S", status: "active", customer_class: "A", city: "Aarhus", postal_code: "8000", market: "Danmark", industry: "window", cvr: "10000001", key_info: "Rammeaftale til 31.12.2027. Ring altid til indkøbschefen før besøg." , last: 5 },
  { name: "Møbelfabrikken Thy ApS", status: "active", customer_class: "B", city: "Thisted", postal_code: "7700", market: "Danmark", industry: "furniture", cvr: "10000002", last: 2 },
  { name: "Trappeværkstedet I/S", status: "active", customer_class: "C", city: "Odense", postal_code: "5000", market: "Danmark", industry: "stairs", last: null },
  { name: "Byggemarked Syd A/S", status: "active", customer_class: "A", city: "Kolding", postal_code: "6000", market: "Danmark", industry: "diy", cvr: "10000004", last: 1 },
  { name: "Svensk Fönster AB", status: "prospect", customer_class: "B", city: "Malmö", country: "SE", market: "Sverige", industry: "window", last: null },
  { name: "Norsk Trapp AS", status: "inactive", customer_class: "C", city: "Bergen", country: "NO", market: "Norge", industry: "stairs", last: 20 },
];

for (const { last, ...o } of orgs) {
  const { data: org, error: e } = await supabase
    .from("organizations")
    .insert({ ...o, account_manager_id: userId, created_by: userId })
    .select("id")
    .single();
  if (e) { console.error(o.name, e.message); continue; }
  if (last !== null) {
    await supabase.from("interactions").insert({
      organization_id: org.id, type: "physical_visit", occurred_on: iso(last),
      summary: "Besøg (demodata)", owner_id: userId, created_by: userId,
    });
  }
}
console.log(`Demodata oprettet. Log ind med ${email} / ${password}`);
