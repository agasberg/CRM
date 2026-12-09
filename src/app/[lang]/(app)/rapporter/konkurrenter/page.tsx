import Link from "next/link";
import { Suspense } from "react";
import { Card, SectionTitle } from "@/components/ui/Card";
import { LoadingBlock } from "@/components/ui/Loading";
import { PageHeader } from "@/components/ui/PageHeader";
import { Table, Td, Th, Tr } from "@/components/ui/Table";
import { ReportNav } from "@/components/reports/ReportNav";
import { createClient } from "@/lib/supabase/server";
import { competitorReport, reportClasses, type CompetitorReportRow, type Fill } from "@/domain/reports/competitor-report";
import { toQueryString, type ListParams } from "@/domain/organizations/list-params";
import { getFormat, getMessages } from "@/i18n/server";
import { intlLocale } from "@/i18n/locales";

export async function generateMetadata() {
  const t = (await getMessages()).reports;
  return { title: `${t.comp.title} · ${t.eyebrow}` };
}

/** ?vis=emner or ?vis=alle; active customers by default. */
const scopes = { "": "active", emner: "prospect", alle: "all" } as const;
type ScopeKey = keyof typeof scopes;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function CompetitorReportPage({ searchParams }: { searchParams: SearchParams }) {
  const t = (await getMessages()).reports;
  return (
    <>
      <PageHeader eyebrow={t.eyebrow} title={t.comp.title}>
        <p className="mt-3 max-w-3xl text-ink-muted">{t.comp.intro}</p>
      </PageHeader>
      <ReportNav current="competitors" />
      <Suspense fallback={<LoadingBlock />}>
        <Report searchParams={searchParams} />
      </Suspense>
    </>
  );
}

const pctTone = (f: Fill) => (f.pct === null ? "text-ink-muted" : f.pct >= 80 ? "text-ok" : f.pct >= 50 ? "text-soon" : "text-overdue");

async function Report({ searchParams }: { searchParams: SearchParams }) {
  const raw = (await searchParams).vis;
  const scopeKey: ScopeKey = raw === "emner" || raw === "alle" ? raw : "";
  const scope = scopes[scopeKey];
  const [m, f] = await Promise.all([getMessages(), getFormat()]);
  const t = m.reports.comp;
  const supabase = await createClient();

  const rows: CompetitorReportRow[] = [];
  for (let start = 0; ; start += 1000) {
    let q = supabase
      .from("organization_overview")
      .select("account_manager_id, account_manager_name, customer_class, market, competitor_status, competitor_ids, main_competitor_id, own_production")
      .is("deleted_at", null);
    q = scope === "all" ? q.in("status", ["active", "prospect"]) : q.eq("status", scope);
    const { data, error } = await q.order("id").range(start, start + 999);
    if (error) throw new Error(`Kunne ikke hente kunder: ${error.message}`);
    rows.push(...(data as CompetitorReportRow[]));
    if (data.length < 1000) break;
  }
  const { data: competitors, error } = await supabase.from("competitors").select("id, name, is_active");
  if (error) throw new Error(`Kunne ikke hente konkurrenter: ${error.message}`);

  const rep = competitorReport(rows, competitors ?? [], { noOwner: m.reports.noOwner, noMarket: t.noMarket }, intlLocale[f.locale]);
  const status = scope === "all" ? "" : scope;
  const list = (p: Partial<ListParams>) => `/kunder${toQueryString({ status, ...p })}`;
  const n = (x: number) => f.number(x);
  const pct = (x: number | null) => (x === null ? t.none : m.reports.pct(x));

  const fillCell = (fill: Fill, p: Partial<ListParams>) => (
    <div className="flex flex-col items-end">
      <span className={`text-lg font-semibold whitespace-nowrap tabular ${pctTone(fill)}`}>{pct(fill.pct)}</span>
      <span className="text-sm whitespace-nowrap text-ink-muted tabular">{t.filledOf(fill.filled, fill.customers)}</span>
      {fill.notFilled > 0 && (
        <Link href={list({ ...p, konkurrent: "ikke-udfyldt" })} className="text-sm whitespace-nowrap text-overdue underline">
          {t.showNotFilled(fill.notFilled)}
        </Link>
      )}
    </div>
  );

  return (
    <div className="flex flex-col gap-6">
      <nav aria-label={t.scopeLabel} className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-semibold text-navy">{t.scopeLabel}:</span>
        {(Object.keys(scopes) as ScopeKey[]).map((k) => (
          <Link
            key={k}
            href={k ? `/rapporter/konkurrenter?vis=${k}` : "/rapporter/konkurrenter"}
            aria-current={k === scopeKey ? "page" : undefined}
            className={
              k === scopeKey
                ? "rounded-full bg-navy px-3 py-1 font-semibold text-white"
                : "rounded-full border border-line bg-white px-3 py-1 text-navy hover:border-navy"
            }
          >
            {t.scope[scopes[k]]}
          </Link>
        ))}
      </nav>

      <Card>
        <SectionTitle>{t.fillTitle}</SectionTitle>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
          {[[m.reports.total, rep.total, ""] as const, ...reportClasses.map((k) => [m.reports.classLabel(k), rep.byClass[k], k] as const)].map(([label, fill, k]) => (
            <div key={label}>
              <dt className="text-xs font-bold tracking-[0.08em] text-ink-muted uppercase">{label}</dt>
              <dd className={`text-3xl font-semibold whitespace-nowrap tabular ${pctTone(fill)}`}>{pct(fill.pct)}</dd>
              <dd className="text-sm text-ink-muted tabular">
                {t.filledOf(fill.filled, fill.customers)}
                {fill.notFilled > 0 && (
                  <>
                    <br />
                    <Link href={list({ klasse: k, konkurrent: "ikke-udfyldt" })} className="text-overdue underline">
                      {t.notFilled(fill.notFilled)}
                    </Link>
                  </>
                )}
              </dd>
            </div>
          ))}
        </dl>
        <h3 className="mt-6 mb-2 text-base">{t.answers}</h3>
        <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          {[
            [t.known, rep.total.known, ""],
            [t.unknown, rep.total.unknown, "ved-ikke"],
            [t.sole, rep.total.sole, "ene"],
            [t.own, rep.ownProduction, "egen"],
          ].map(([label, count, key]) => (
            <li key={label as string}>
              <span className="text-ink-muted">{label}: </span>
              {key && (count as number) > 0 ? (
                <Link href={list({ konkurrent: key as string })} className="font-semibold text-navy underline tabular">{n(count as number)}</Link>
              ) : (
                <strong className="text-navy tabular">{n(count as number)}</strong>
              )}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm text-ink-muted">{t.fillIntro}</p>
        {rep.removed > 0 && <p className="mt-2 text-sm text-ink-muted">{t.removedNote(rep.removed)}</p>}
      </Card>

      <Card>
        <SectionTitle>{t.competitorsTitle}</SectionTitle>
        {rep.competitors.length === 0 ? (
          <p className="text-ink-muted">{t.noCompetitors}</p>
        ) : (
          <Table caption={t.caption}>
            <thead>
              <tr>
                <Th>{t.competitor}</Th>
                <Th className="text-right">{t.customers}</Th>
                <Th className="text-right"><abbr title={t.mainTitle} className="no-underline">{t.mainCol}</abbr></Th>
                <Th className="hidden text-right sm:table-cell"><abbr title={t.shareTitle} className="no-underline">{t.share}</abbr></Th>
                {reportClasses.map((k) => <Th key={k} className="hidden text-right md:table-cell">{m.reports.classLabel(k)}</Th>)}
                <Th className="hidden lg:table-cell">{t.topMarkets}</Th>
              </tr>
            </thead>
            <tbody>
              {rep.competitors.map((c) => (
                <Tr key={c.id}>
                  <Td>
                    <span className="font-semibold whitespace-nowrap text-navy">{c.name}</span>
                    {!c.isActive && <span className="ml-1 text-sm text-ink-muted">{t.inactive}</span>}
                  </Td>
                  <Td className="text-right tabular">
                    {c.customers > 0 ? <Link href={list({ konkurrent: c.id })} className="font-semibold text-navy underline">{n(c.customers)}</Link> : n(0)}
                  </Td>
                  <Td className="text-right tabular">{n(c.main)}</Td>
                  <Td className="hidden text-right whitespace-nowrap tabular sm:table-cell">{pct(c.sharePct)}</Td>
                  {reportClasses.map((k) => (
                    <Td key={k} className="hidden text-right tabular md:table-cell">
                      {c.byClass[k] > 0 ? <Link href={list({ konkurrent: c.id, klasse: k })} className="text-navy underline">{n(c.byClass[k])}</Link> : n(0)}
                    </Td>
                  ))}
                  <Td className="hidden text-sm lg:table-cell">
                    {c.topMarkets.length ? c.topMarkets.map((x) => `${x.market} (${n(x.customers)})`).join(", ") : t.none}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
        <p className="mt-3 text-sm text-ink-muted">{t.legend}</p>
      </Card>

      <div className="grid grid-cols-1 gap-6 *:min-w-0 lg:grid-cols-2">
        <Card>
          <SectionTitle>{t.byOwner}</SectionTitle>
          {rep.owners.length === 0 ? (
            <p className="text-ink-muted">{t.noCustomers}</p>
          ) : (
            <Table caption={t.ownerCaption}>
              <thead>
                <tr>
                  <Th>{m.reports.owner}</Th>
                  <Th className="text-right">{t.fillTitle}</Th>
                </tr>
              </thead>
              <tbody>
                {rep.owners.map((o) => (
                  <Tr key={o.key ?? "none"}>
                    <Td className="font-semibold text-navy">{o.label}</Td>
                    <Td className="text-right">{fillCell(o.fill, o.key ? { ansvarlig: o.key } : {})}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>

        <Card>
          <SectionTitle>{t.byMarket}</SectionTitle>
          {rep.markets.length === 0 ? (
            <p className="text-ink-muted">{t.noCustomers}</p>
          ) : (
            <Table caption={t.marketCaption}>
              <thead>
                <tr>
                  <Th>{t.market}</Th>
                  <Th className="text-right">{t.fillTitle}</Th>
                  <Th>{t.topCompetitor}</Th>
                </tr>
              </thead>
              <tbody>
                {rep.markets.map((x) => (
                  <Tr key={x.key ?? "none"}>
                    <Td className="font-semibold text-navy">{x.label}</Td>
                    <Td className="text-right">{x.key ? fillCell(x.fill, { marked: x.key }) : fillCell({ ...x.fill, notFilled: 0 }, {})}</Td>
                    <Td>
                      {x.top && x.key ? (
                        <Link href={list({ konkurrent: x.top.id, marked: x.key })} className="text-navy underline">
                          {x.top.name} ({n(x.top.customers)})
                        </Link>
                      ) : (
                        t.none
                      )}
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      </div>
    </div>
  );
}
