import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Card, SectionTitle } from "@/components/ui/Card";
import { LoadingBlock } from "@/components/ui/Loading";
import { PageHeader } from "@/components/ui/PageHeader";
import { Table, Td, Th, Tr } from "@/components/ui/Table";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { classes, visitReport, type Counts, type ReportRow } from "@/domain/reports/visit-report";
import { toQueryString } from "@/domain/organizations/list-params";
import { formatNumber } from "@/lib/format";

export const metadata: Metadata = { title: "Rapporter" };

export default function ReportsPage() {
  return (
    <>
      <PageHeader eyebrow="Rapporter" title="Besøg til tiden">
        <p className="mt-3 max-w-3xl text-ink-muted">
          Aktive kunder med faste besøg, fordelt på kundeklasse og kundeansvarlig. <strong>Til tiden</strong> betyder, at kunden
          er i orden eller først skal besøges snart. Kunder med <em>Ingen faste besøg</em> tæller ikke med i procenten.
          Klik på et tal for at se kunderne.
        </p>
      </PageHeader>
      <Suspense fallback={<LoadingBlock />}>
        <Report />
      </Suspense>
    </>
  );
}

const pctText = (c: Counts) => (c.pct === null ? "–" : `${c.pct} %`);
const pctTone = (c: Counts) => (c.pct === null ? "text-ink-muted" : c.pct >= 90 ? "text-ok" : c.pct >= 70 ? "text-soon" : "text-overdue");

/** Link to the customer list with the matching filters. */
function listHref(f: { ansvarlig?: string | null; klasse?: string; besoeg?: "forfalden" | "aldrig" | "ingen" }) {
  return `/kunder${toQueryString({ status: "active", ansvarlig: f.ansvarlig ?? "", klasse: f.klasse ?? "", besoeg: f.besoeg ?? "" })}`;
}

function Cell({ c, ansvarlig, klasse }: { c: Counts; ansvarlig?: string | null; klasse?: string }) {
  const late = c.overdue + c.neverVisited;
  return (
    <div className="flex flex-col items-end">
      <span className={`text-lg font-semibold tabular ${pctTone(c)}`}>{pctText(c)}</span>
      <span className="text-sm whitespace-nowrap text-ink-muted tabular">{c.onTime} af {c.customers}</span>
      {late > 0 && (
        <Link href={listHref({ ansvarlig, klasse, besoeg: "forfalden" })} className="text-sm whitespace-nowrap text-overdue underline">
          {late} forfaldne
        </Link>
      )}
    </div>
  );
}

async function Report() {
  await getCurrentUser();
  const supabase = await createClient();
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Copenhagen" }).format(new Date());
  const from = new Date(new Date(`${today}T00:00:00Z`).getTime() - 366 * 86400000).toISOString().slice(0, 10);

  const rows: ReportRow[] = [];
  for (let start = 0; ; start += 1000) {
    const { data, error } = await supabase
      .from("organization_overview")
      .select("account_manager_id, account_manager_name, customer_class, visit_state")
      .eq("status", "active")
      .is("deleted_at", null)
      .order("id")
      .range(start, start + 999);
    if (error) throw new Error(`Kunne ikke hente kunder: ${error.message}`);
    rows.push(...(data as ReportRow[]));
    if (data.length < 1000) break;
  }
  const { data: visits } = await supabase
    .from("interactions")
    .select("owner_id, occurred_on")
    .eq("type", "physical_visit")
    .is("deleted_at", null)
    .gt("occurred_on", from)
    .limit(20000);

  const rep = visitReport(rows, visits ?? [], today);

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <SectionTitle>Alle aktive kunder</SectionTitle>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
          {[["I alt", rep.total, ""] as const, ...classes.map((k) => [`Klasse ${k}`, rep.byClass[k], k] as const)].map(([label, c, k]) => (
            <div key={label}>
              <dt className="text-xs font-bold tracking-[0.08em] text-ink-muted uppercase">{label}</dt>
              <dd className={`text-3xl font-semibold tabular ${pctTone(c)}`}>{pctText(c)}</dd>
              <dd className="text-sm text-ink-muted tabular">
                {c.onTime} af {c.customers} til tiden
                {c.overdue + c.neverVisited > 0 && (
                  <>
                    <br />
                    <Link href={listHref({ klasse: k, besoeg: "forfalden" })} className="text-overdue underline">
                      {c.overdue} forfaldne, {c.neverVisited} aldrig besøgt
                    </Link>
                  </>
                )}
                {c.exempt > 0 && <><br />{c.exempt} uden faste besøg</>}
              </dd>
            </div>
          ))}
        </dl>
      </Card>

      <Card>
        <SectionTitle>Pr. kundeansvarlig</SectionTitle>
        {rep.owners.length === 0 ? (
          <p className="text-ink-muted">Ingen aktive kunder endnu.</p>
        ) : (
          <Table caption="Besøg til tiden pr. kundeansvarlig og klasse">
            <thead>
              <tr>
                <Th>Kundeansvarlig</Th>
                <Th className="text-right">I alt</Th>
                {classes.map((k) => <Th key={k} className="hidden text-right md:table-cell">Klasse {k}</Th>)}
                <Th className="hidden text-right lg:table-cell"><abbr title="Fysiske besøg de sidste 90 dage" className="no-underline">Besøg 90 d.</abbr></Th>
                <Th className="hidden text-right lg:table-cell"><abbr title="Fysiske besøg de sidste 12 måneder" className="no-underline">Besøg 12 mdr.</abbr></Th>
              </tr>
            </thead>
            <tbody>
              {rep.owners.map((o) => (
                <Tr key={o.id ?? "none"}>
                  <Td>
                    <Link href={listHref({ ansvarlig: o.id })} className="font-semibold text-navy underline">{o.name}</Link>
                    <div className="text-sm text-ink-muted">{formatNumber(o.total.customers + o.total.exempt)} aktive kunder</div>
                  </Td>
                  <Td className="text-right"><Cell c={o.total} ansvarlig={o.id} /></Td>
                  {classes.map((k) => (
                    <Td key={k} className="hidden text-right md:table-cell"><Cell c={o.byClass[k]} ansvarlig={o.id} klasse={k} /></Td>
                  ))}
                  <Td className="hidden text-right tabular lg:table-cell">{formatNumber(o.physicalVisits90d)}</Td>
                  <Td className="hidden text-right tabular lg:table-cell">{formatNumber(o.physicalVisits12m)}</Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
        <p className="mt-3 text-sm text-ink-muted">
          Grøn: mindst 90 % til tiden. Orange: 70–89 %. Rød: under 70 %. <em>Besøg</em> er fysiske besøg de sidste 90 dage og 12 måneder, talt på den, der loggede besøget.
        </p>
      </Card>
    </div>
  );
}
