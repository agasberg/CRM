/**
 * LOCAL DEVELOPMENT ONLY: demo users and ~130 fictional customers.
 *   npm run db:seed-dev
 * Refuses to run against anything other than a local database.
 *
 * Logins:  admin@example.com / Admin12345  (Admin)
 *          saelger@example.com / Saelger12345  (Sælger)
 */
import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { fakeCustomers, rng } from "./lib/fake-customers.mts";
import { createLogin, type NewLogin } from "./lib/create-login.mts";

config({ path: ".env.local", quiet: true });

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const secret = process.env.SUPABASE_SECRET_KEY!;
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(url)) {
  console.error("seed-dev kører kun mod en lokal database.");
  process.exit(1);
}

const supabase = createClient(url, secret, { auth: { persistSession: false } });

async function ensureUser(email: string, password: string, fullName: string, role: NewLogin["role"]) {
  const { user } = await createLogin(supabase, { email, password, fullName, role });
  if (user) return user.id;
  const { data: list } = await supabase.auth.admin.listUsers();
  const found = list.users.find((u) => u.email === email);
  if (!found) throw new Error(`Kunne ikke oprette ${email}`);
  return found.id;
}

const adminId = await ensureUser("admin@example.com", "Admin12345", "Demo Salgschef", "admin");
const salesId = await ensureUser("saelger@example.com", "Saelger12345", "Kollega Eksempel", "sales");

const { count } = await supabase.from("organizations").select("id", { count: "exact", head: true });
if ((count ?? 0) > 0) {
  console.log(`Databasen har allerede ${count} kunder – ingen nye demodata. Kør 'npm run db:reset' for at starte forfra.`);
  process.exit(0);
}

const r = rng(42);
const pick = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length)];
const countryCode: Record<string, string> = { Danmark: "DK", Benelux: "NL", Sverige: "SE", Norge: "NO", Tyskland: "DE" };
const currency: Record<string, string> = { Danmark: "DKK", Benelux: "EUR", Sverige: "SEK", Norge: "NOK", Tyskland: "EUR" };
const industries = ["window", "furniture", "diy", "stairs", "other"];
const today = new Date();
const isoDaysAgo = (d: number) => new Date(today.getTime() - d * 86400000).toISOString().slice(0, 10);

const customers = fakeCustomers(7, { Danmark: 70, Benelux: 30, Sverige: 15, Norge: 8, Tyskland: 7 });
let created = 0;
for (const c of customers) {
  const status = pick(["active", "active", "active", "prospect", "prospect", "inactive"]);
  const cls = pick(["A", "B", "B", "C", "C", "C"]);
  const market = c.market;
  const cc = market === "Benelux" ? pick(["NL", "NL", "BE", "LU"]) : countryCode[market];
  const potential = Math.round((50 + r() * 1500) * 1000);
  const { data: org, error } = await supabase.from("organizations").insert({
    name: c.name,
    status, customer_class: cls,
    account_manager_id: r() < 0.75 ? adminId : salesId,
    registration_number: cc === "DK" && c.registration ? c.registration : r() < 0.5 && c.registration ? c.registration : null,
    website: c.website ? `https://${c.website}` : null,
    street: c.street, postal_code: c.postal, city: c.city, country: cc, market,
    main_phone: c.phone || null, general_email: c.email || null,
    industry: pick(industries), lead_source: pick(["trade_fair", "inbound", "outbound", "referral", null]),
    wood_species: pick([["pine"], ["spruce"], ["pine", "spruce"], []]),
    annual_potential_amount: potential, annual_potential_currency: currency[market],
    annual_potential_m3: Math.round(100 + r() * 5000),
    customer_turnover_amount: r() < 0.6 ? Math.round((2 + r() * 150) * 1e6) : null,
    customer_turnover_currency: currency[market],
    sales_12m_amount: status === "active" ? Math.round(potential * (0.1 + r() * 0.8)) : null,
    sales_24m_amount: status === "active" ? Math.round(potential * (0.3 + r() * 1.5)) : null,
    sales_36m_amount: status === "active" ? Math.round(potential * (0.5 + r() * 2.2)) : null,
    sales_12m_volume_m3: status === "active" ? Math.round(50 + r() * 2500) : null,
    sales_currency: currency[market],
    sales_as_of: status === "active" ? isoDaysAgo(3) : null,
    sales_source: status === "active" ? "import" : null,
    current_suppliers: c.production || null,
    key_info: r() < 0.2 ? pick(["Rammeaftale til udgangen af 2027.", "Ring altid til indkøbschefen før besøg.", "Leveringstid aftalt til 3 uger.", "Betalingsbetingelser 30 dage netto."]) : null,
    created_by: adminId,
  }).select("id").single();
  if (error) { console.error(c.name, error.message); continue; }
  created++;
  // A physical visit for most active customers (spread over the last 2 years).
  if (status !== "prospect" && r() < 0.8) {
    await supabase.from("interactions").insert({
      organization_id: org.id, type: "physical_visit", occurred_on: isoDaysAgo(Math.floor(r() * 700)),
      summary: "Besøg (demodata)", owner_id: adminId, created_by: adminId,
    });
  }
}
// Fictional contact persons and reminders.
const firstNames = ["Anne", "Peter", "Mette", "Lars", "Sofie", "Jens", "Eva", "Thomas", "Karin", "Mikkel", "Lotte", "Henrik"];
const lastNames = ["Jensen", "Nielsen", "Hansen", "Pedersen", "Andersen", "de Vries", "Janssens", "Lindqvist", "Berg", "Schmidt"];
const titlesC = ["Indkøbschef", "Direktør", "Produktionschef", "Indkøber", "Lagerchef", "Ejer"];
const { data: allOrgs } = await supabase.from("organizations").select("id, account_manager_id").limit(200);
let contactCount = 0;
let taskCount = 0;
for (const o of allOrgs ?? []) {
  const n = Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const first = pick(firstNames), last = pick(lastNames);
    const { error: e } = await supabase.from("contacts").insert({
      organization_id: o.id, full_name: `${first} ${last}`, title: pick(titlesC), created_by: adminId,
      email: `${first}.${last}`.toLowerCase().replace(/[^a-z.]/g, "") + "@kunde.example",
      phone: `+45 ${Math.floor(10000000 + r() * 89999999)}`, is_primary: i === 0, buying_role: pick(["decision_maker", "influencer", "user"]),
    });
    if (!e) contactCount++;
  }
  if (r() < 0.12) {
    await supabase.from("tasks").insert({
      organization_id: o.id, owner_id: o.account_manager_id, created_by: adminId, type: pick(["call", "email", "quote", "other"]),
      due_on: isoDaysAgo(Math.floor(r() * 14) - 9), note: pick(["Følg op på tilbud", "Ring om næste ordre", "Send prisliste", "Aftal besøg"]),
    });
    taskCount++;
  }
}
console.log(`${contactCount} kontaktpersoner og ${taskCount} påmindelser oprettet.`);

// Fictional sales cases across the pipeline.
const { data: orgList } = await supabase.from("organizations").select("id, account_manager_id, status").limit(200);
const titles = ["Rammeaftale 2027", "Fyr til vinduesprofiler", "Gran til trapper", "Sortimentsudvidelse", "Pilotordre", "Lister til ny kollektion", "Kvartalsaftale", "Prøvelevering KD-fyr"];
let cases = 0;
for (const o of (orgList ?? []).slice(0, 60)) {
  if (r() < 0.45) continue;
  const stage = pick(["lead", "lead", "opportunity", "opportunity", "closed"]);
  const amount = Math.round((40 + r() * 900) * 1000);
  const row: Record<string, unknown> = {
    title: pick(titles), organization_id: o.id, owner_id: o.account_manager_id, stage, created_by: adminId,
    amount: stage === "lead" && r() < 0.6 ? null : amount,
  };
  if (stage !== "lead") {
    row.quote_date = isoDaysAgo(Math.floor(r() * 60));
    row.expected_close_date = isoDaysAgo(-Math.floor(r() * 120) + 20);
    row.amount = amount;
  }
  if (stage === "closed") {
    const outcome = pick(["won", "won", "lost", "cancelled"]);
    row.outcome = outcome;
    row.closed_on = isoDaysAgo(Math.floor(r() * 200));
    if (outcome === "won") row.final_amount = Math.round(amount * (0.8 + r() * 0.3));
    else row.outcome_reason = outcome === "lost" ? pick(["Valgte en konkurrent", "For høj pris", "Kunden sagde nej"]) : "Projektet blev droppet";
  }
  const { error: e } = await supabase.from("sales_cases").insert(row);
  if (!e) cases++;
}

console.log(`Demodata oprettet: ${created} kunder og ${cases} salgssager.`);
console.log("Log ind med admin@example.com / Admin12345 (eller saelger@example.com / Saelger12345)");
