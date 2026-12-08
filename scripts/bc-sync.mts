/**
 * Business Central → CRM: updates "Vores salg til kunden" (12/24/36 months and
 * bought m³ the last 12 months) for every customer linked to Business Central.
 * Read-only towards Business Central. Runs every night (see .github/workflows/nightly.yml)
 * and can be started by hand:
 *
 *   npm run bc:sync                     fetch from Business Central and update the CRM
 *   npm run bc:sync -- --dry-run        fetch and show what would change, without changing anything
 *   npm run bc:sync -- --file data.json use a file instead of Business Central (test / manual export)
 *   npm run bc:sync -- --as-of 2026-12-31   compute figures up to another day than today
 *
 * Settings (environment variables, see docs/business-central.md):
 *   NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY            the CRM database
 *   BC_TENANT_ID, BC_ENVIRONMENT, BC_CLIENT_ID, BC_CLIENT_SECRET,
 *   BC_COMPANY_ID or BC_COMPANY_NAME                         Business Central
 *   BC_LOCAL_CURRENCY (default DKK), BC_M3_UNITS (default M3; comma-separated)
 *
 * Every run is logged in erp_sync_runs and shown under Indstillinger → Business Central.
 */
import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import {
  aggregateSales, figuresChanged, matchCustomers,
  type BcCustomer, type BcDocument, type CrmCustomer, type Warning,
} from "../src/domain/erp/business-central.ts";
import { BcApi, bcConfigFromEnv } from "../src/domain/erp/bc-api.ts";

config({ path: ".env.local", quiet: true });

const { values: args } = parseArgs({
  options: { "dry-run": { type: "boolean", default: false }, file: { type: "string" }, "as-of": { type: "string" } },
});
const mode = args.file ? "file" : args["dry-run"] ? "dry_run" : "live";
const write = !args["dry-run"];
const copenhagenToday = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Copenhagen" }).format(new Date());
const asOf = args["as-of"] ?? copenhagenToday;
if (!/^\d{4}-\d{2}-\d{2}$/.test(asOf)) throw new Error("--as-of skal være en dato som 2026-12-31");

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !secret) {
  console.error("Mangler NEXT_PUBLIC_SUPABASE_URL og SUPABASE_SECRET_KEY.");
  process.exit(1);
}
const db = createClient(url, secret, { auth: { persistSession: false } });

const { data: run, error: runError } = await db.from("erp_sync_runs").insert({ mode, period_end: asOf }).select("id").single();
if (runError) {
  console.error(`Kunne ikke starte loggen: ${runError.message}`);
  process.exit(1);
}
const finish = (values: Record<string, unknown>) =>
  db.from("erp_sync_runs").update({ finished_at: new Date().toISOString(), ...values }).eq("id", run.id);

try {
  // 1. Read from Business Central (or the file)
  let customers: BcCustomer[];
  let documents: BcDocument[];
  if (args.file) {
    const data = JSON.parse(await readFile(args.file, "utf8")) as { customers: BcCustomer[]; documents: BcDocument[] };
    ({ customers, documents } = data);
  } else {
    const api = new BcApi(bcConfigFromEnv(process.env));
    [customers, documents] = await Promise.all([api.customers(), api.salesDocuments(asOf)]);
  }
  console.log(`Hentet ${customers.length} kunder og ${documents.length} fakturaer/kreditnotaer (perioden slutter ${asOf}).`);

  // 2. Compute the figures
  const { figures, warnings } = aggregateSales(customers, documents, {
    asOf,
    localCurrency: (process.env.BC_LOCAL_CURRENCY || "DKK").toUpperCase(),
    m3Units: (process.env.BC_M3_UNITS || "M3").split(","),
  });

  // 3. Link to CRM customers
  type CrmRow = CrmCustomer & {
    sales_12m_amount: number | null; sales_24m_amount: number | null; sales_36m_amount: number | null;
    sales_12m_volume_m3: number | null; sales_currency: string; sales_source: string | null;
  };
  const crm: CrmRow[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from("organizations")
      .select("id, name, bc_customer_no, customer_number, sales_12m_amount, sales_24m_amount, sales_36m_amount, sales_12m_volume_m3, sales_currency, sales_source")
      .is("deleted_at", null).order("id").range(from, from + 999);
    if (error) throw new Error(`Kunne ikke læse kunder: ${error.message}`);
    crm.push(...data);
    if (data.length < 1000) break;
  }
  const { matches, unmatched } = matchCustomers(customers, crm);
  const byId = new Map(crm.map((c) => [c.id, c]));

  // 4. Write the changes (only customers whose figures changed)
  let updated = 0;
  const rowErrors: Warning[] = [];
  for (const m of matches) {
    const next = figures.get(m.bcNumber)!;
    const current = byId.get(m.organizationId)!;
    const linkNumber = m.via === "customer_number";
    if (!figuresChanged(current, next) && !linkNumber) continue;
    updated++;
    if (!write) {
      console.log(`  ${current.name}: 12 mdr. ${next.sales_12m_amount} ${next.sales_currency}, ${next.sales_12m_volume_m3} m³`);
      continue;
    }
    const { error } = await db.from("organizations").update({
      ...next,
      sales_source: "erp",
      sales_as_of: asOf,
      // Matched via the internal customer number: remember the link for next time.
      ...(linkNumber ? { bc_customer_no: m.bcNumber } : {}),
    }).eq("id", m.organizationId);
    if (error) rowErrors.push({ customerNumber: m.bcNumber, document: "", message: `${current.name}: ${error.message}` });
  }

  // Unmatched BC customers are only interesting when they have bought something.
  const unmatchedWithSales = unmatched
    .filter((u) => (figures.get(u.number)?.sales_36m_amount ?? 0) !== 0)
    .map((u) => ({ number: u.number, name: u.displayName, sales_12m_amount: figures.get(u.number)!.sales_12m_amount, currency: figures.get(u.number)!.sales_currency }));

  const allWarnings = [...rowErrors, ...warnings];
  await finish({
    status: rowErrors.length ? "partial" : "succeeded",
    customers_read: customers.length,
    documents_read: documents.length,
    customers_matched: matches.length,
    customers_updated: write ? updated - rowErrors.length : 0,
    unmatched: unmatchedWithSales.slice(0, 500),
    warnings: allWarnings.slice(0, 500),
  });
  console.log(
    `${matches.length} kunder er koblet til Business Central. ${write ? "Opdateret" : "Ville blive opdateret"}: ${updated}.` +
      ` Uden kobling (med salg): ${unmatchedWithSales.length}. Advarsler: ${allWarnings.length}.`,
  );
  if (rowErrors.length) process.exitCode = 1;
} catch (e) {
  const message = e instanceof Error ? e.message : String(e);
  await finish({ status: "failed", error: message.slice(0, 4000) });
  console.error(`Synkronisering fejlede: ${message}`);
  process.exit(1);
}
