import Link from "next/link";
import { Suspense } from "react";
import { Card, SectionTitle } from "@/components/ui/Card";
import { LoadingBlock } from "@/components/ui/Loading";
import { PageHeader } from "@/components/ui/PageHeader";
import { ReportNav } from "@/components/reports/ReportNav";
import { Table, Td, Th, Tr } from "@/components/ui/Table";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { classes, visitReport, type Counts, type ReportRow } from "@/domain/reports/visit-report";
import { toQueryString } from "@/domain/organizations/list-params";
import { getFormat, getMessages } from "@/i18n/server";
import { intlLocale } from "@/i18n/locales";
import type { Messages } from "@/i18n/messages";

export async function generateMetadata() {
  return { title: (await getMessages()).common.nav.reports };
}

export default async function ReportsPage() {
  const t = (await getMessages()).reports;
  return (
    <>
      <PageHeader eyebrow={t.eyebrow} title={t.title}>
        <p className="mt-3 max-w-3xl text-ink-muted">
          {t.intro1}<strong>{t.introOnTime}</strong>{t.intro2}<em>{t.introExempt}</em>{t.intro3}
        </p>
      </PageHeader>
      <ReportNav current="visits" />
      <Suspense fallback={<LoadingBlock />}>
        <Report />
      </Suspense>
    </>
  );
}

const pctText = (t: Messages["reports"], c: Counts) => (c.pct === null ? "–" : t.pct(c.pct));
const pctTone = (c: Counts) => (c.pct === null ? "text-ink-muted" : c.pct >= 90 ? "text-ok" : c.pct >= 70 ? "text-soon" : "text-overdue");

/** Link to the customer list with the matching filters. */
function listHref(f: { ansvarlig?: string | null; klasse?: string; besoeg?: "forfalden" | "aldrig" | "ingen" }) {
  return `/kunder${toQueryString({ status: "active", ansvarlig: f.ansvarlig ?? "", klasse: f.klasse ?? "", besoeg: f.besoeg ?? "" })}`;
}

function Cell({ t, c, ansvarlig, klasse }: { t: Messages["reports"]; c: Counts; ansvarlig?: string | null; klasse?: string }) {
  const late = c.overdue + c.neverVisited;
  return (
    <div className="flex flex-col items-end">
      <span className={`text-lg font-semibold tabular ${pctTone(c)}`}>{pctText(t, c)}</span>
      <span className="text-sm whitespace-nowrap text-ink-muted tabular">{t.of(c.onTime, c.customers)}</span>
      {late > 0 && (
        <Link href={listHref({ ansvarlig, klasse, besoeg: "forfalden" })} className="text-sm whitespace-nowrap text-overdue underline">
          {t.late(late)}
        </Link>
      )}
    </div>
  );
}

async function Report() {
  const [, m, f] = await Promise.all([getCurrentUser(), getMessages(), getFormat()]);
  const t = m.reports;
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

  const rep = visitReport(rows, visits ?? [], today, t.noOwner, intlLocale[f.locale]);

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <SectionTitle>{t.allActive}</SectionTitle>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
          {[[t.total, rep.total, ""] as const, ...classes.map((k) => [t.classLabel(k), rep.byClass[k], k] as const)].map(([label, c, k]) => (
            <div key={label}>
              <dt className="text-xs font-bold tracking-[0.08em] text-ink-muted uppercase">{label}</dt>
              <dd className={`text-3xl font-semibold tabular ${pctTone(c)}`}>{pctText(t, c)}</dd>
              <dd className="text-sm text-ink-muted tabular">
                {t.onTimeOf(c.onTime, c.customers)}
                {c.overdue + c.neverVisited > 0 && (
                  <>
                    <br />
                    <Link href={listHref({ klasse: k, besoeg: "forfalden" })} className="text-overdue underline">
                      {t.lateAndNever(c.overdue, c.neverVisited)}
                    </Link>
                  </>
                )}
                {c.exempt > 0 && <><br />{t.exempt(c.exempt)}</>}
              </dd>
            </div>
          ))}
        </dl>
      </Card>

      <Card>
        <SectionTitle>{t.byOwner}</SectionTitle>
        {rep.owners.length === 0 ? (
          <p className="text-ink-muted">{t.noActive}</p>
        ) : (
          <Table caption={t.caption}>
            <thead>
              <tr>
                <Th>{t.owner}</Th>
                <Th className="text-right">{t.total}</Th>
                {classes.map((k) => <Th key={k} className="hidden text-right md:table-cell">{t.classLabel(k)}</Th>)}
                <Th className="hidden text-right lg:table-cell"><abbr title={t.visits90Title} className="no-underline">{t.visits90}</abbr></Th>
                <Th className="hidden text-right lg:table-cell"><abbr title={t.visits12Title} className="no-underline">{t.visits12}</abbr></Th>
              </tr>
            </thead>
            <tbody>
              {rep.owners.map((o) => (
                <Tr key={o.id ?? "none"}>
                  <Td>
                    <Link href={listHref({ ansvarlig: o.id })} className="font-semibold text-navy underline">{o.name}</Link>
                    <div className="text-sm text-ink-muted">{t.activeCustomers(f.number(o.total.customers + o.total.exempt))}</div>
                  </Td>
                  <Td className="text-right"><Cell t={t} c={o.total} ansvarlig={o.id} /></Td>
                  {classes.map((k) => (
                    <Td key={k} className="hidden text-right md:table-cell"><Cell t={t} c={o.byClass[k]} ansvarlig={o.id} klasse={k} /></Td>
                  ))}
                  <Td className="hidden text-right tabular lg:table-cell">{f.number(o.physicalVisits90d)}</Td>
                  <Td className="hidden text-right tabular lg:table-cell">{f.number(o.physicalVisits12m)}</Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
        <p className="mt-3 text-sm text-ink-muted">
          {t.legend1}<em>{t.legendVisits}</em>{t.legend2}
        </p>
      </Card>
    </div>
  );
}
