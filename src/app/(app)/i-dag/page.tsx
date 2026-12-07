import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Bell, CalendarArrowDown, Car, ChevronLeft, ChevronRight, History } from "lucide-react";
import { buttonClasses } from "@/components/ui/Button";
import { Card, SectionTitle } from "@/components/ui/Card";
import { KpiRow, KpiTile } from "@/components/ui/Kpi";
import { LoadingBlock } from "@/components/ui/Loading";
import { PageHeader } from "@/components/ui/PageHeader";
import { cn } from "@/components/ui/cn";
import { DashboardTasks } from "@/components/dashboard/DashboardTasks";
import { NewTaskButton } from "@/components/dashboard/NewTaskButton";
import { listCustomerChoices } from "@/lib/data/organizations";
import { Suggestions } from "@/components/dashboard/Suggestions";
import { OpenOpportunities } from "@/components/sales/OpenOpportunities";
import { getOpenOpportunities } from "@/lib/data/sales";
import { getCurrentUser } from "@/lib/auth";
import { getDashboard, type Dashboard, type Scope } from "@/lib/data/dashboard";
import { addDaysIso, formatDate, formatMoney, toDanishIsoDate } from "@/lib/format";
import { interactionTypeLabel, taskTypeLabel, visitExemptionReasonLabel } from "@/i18n/da";

export const metadata: Metadata = { title: "I dag" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function TodayPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<><PageHeader eyebrow="Forside" title="I dag" /><LoadingBlock /></>}>
      <Today searchParams={searchParams} />
    </Suspense>
  );
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const longDate = (iso: string, withYear = true) =>
  cap(new Intl.DateTimeFormat("da-DK", { weekday: "long", day: "numeric", month: "long", ...(withYear ? { year: "numeric" } : {}), timeZone: "UTC" })
    .format(new Date(`${iso}T00:00:00Z`)));
const shiftMonth = (month: string, delta: number) => {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
};

function money(list: { currency: string; amount: number }[]) {
  if (list.length === 0) return "0 kr.";
  return list.map((x) => formatMoney(x.amount, x.currency)).join(" + ");
}

async function Today({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const user = await getCurrentUser();
  const today = toDanishIsoDate();
  const scope: Scope = one(sp.vis) === "alle" ? "alle" : "mine";
  const month = /^\d{4}-\d{2}$/.test(one(sp.maaned)) ? one(sp.maaned) : today.slice(0, 7);
  const selected = /^\d{4}-\d{2}-\d{2}$/.test(one(sp.dag)) ? one(sp.dag) : month === today.slice(0, 7) ? today : `${month}-01`;
  const [d, opportunities, customers] = await Promise.all([
    getDashboard(user.id, scope, month),
    getOpenOpportunities(scope === "mine" ? user.id : null),
    user.canWrite ? listCustomerChoices(user.id) : Promise.resolve([]),
  ]);
  const qs = (p: Record<string, string>) => {
    const q = new URLSearchParams({ ...(scope === "alle" ? { vis: "alle" } : {}), ...(month !== today.slice(0, 7) ? { maaned: month } : {}), ...p });
    return `?${q.toString()}`;
  };

  return (
    <>
      <PageHeader
        eyebrow="Forside"
        title="I dag"
        actions={
          <div className="flex rounded-control border border-line bg-white p-1" role="group" aria-label="Vis">
            {(["mine", "alle"] as const).map((s) => (
              <Link key={s} href={s === "alle" ? "?vis=alle" : "?"} aria-current={scope === s ? "true" : undefined}
                className={cn("inline-flex min-h-10 items-center rounded-[6px] px-4 font-semibold", scope === s ? "bg-navy text-on-navy" : "text-navy hover:bg-navy-tint")}>
                {s === "mine" ? "Mine kunder" : "Alle"}
              </Link>
            ))}
          </div>
        }
      >
        <p className="mt-3 text-ink-muted">{longDate(today)}</p>
      </PageHeader>

      <div className="flex flex-col gap-6">
        <KpiRow columns={5}>
          <KpiTile label="Forfaldne besøg" value={<span className={d.kpis.overdue ? "text-overdue" : ""}>{d.kpis.overdue}</span>} />
          <KpiTile label="Aldrig besøgt" value={<span className={d.kpis.neverVisited ? "text-overdue" : ""}>{d.kpis.neverVisited}</span>} note="aktive kunder" />
          <KpiTile label="Påmindelser i dag" value={d.kpis.tasksToday}
            note={d.kpis.tasksLate ? <span className="font-semibold text-overdue">{d.kpis.tasksLate} forfaldne</span> : "ingen forfaldne"} />
          <KpiTile label="Åbne salgsmuligheder" value={<span className="text-xl sm:text-2xl">{money(d.kpis.opportunityValue)}</span>}
            note={`${d.kpis.openOpportunities} sager · ${d.kpis.openLeads} åbne leads`} />
          <KpiTile label={`Vundet i ${today.slice(0, 4)}`} value={d.kpis.won}
            note={`${money(d.kpis.wonValue)} · ${d.kpis.lost} tabt · ${d.kpis.cancelled} annulleret`} />
        </KpiRow>

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <Calendar d={d} month={month} selected={selected} qs={qs} customers={user.canWrite ? customers : null} />
          <div className="flex flex-col gap-6">
            <Card>
              <SectionTitle>Påmindelser</SectionTitle>
              <p className="-mt-2 mb-2 text-sm text-ink-muted">Forfaldne og de næste 7 dage. Nye opgaver oprettes via kalenderen eller på kundekortet.</p>
              <DashboardTasks tasks={d.tasks as never} today={d.today} canWrite={user.canWrite} />
            </Card>
            {d.reviews.length > 0 && (
              <Card>
                <SectionTitle>Genovervej besøg</SectionTitle>
                <p className="-mt-2 mb-2 text-sm text-ink-muted">Kunder med &quot;Ingen faste besøg&quot;, hvor datoen for at genoverveje er nået.</p>
                <ul>
                  {d.reviews.map((r) => (
                    <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-2 last:border-b-0">
                      <span>
                        <Link href={`/kunder/${r.id}`} className="font-semibold text-navy underline">{r.name}</Link>
                        <span className="block text-sm text-ink-muted">
                          {r.visit_exemption_reason && visitExemptionReasonLabel[r.visit_exemption_reason]} · siden {formatDate(r.visit_review_on)}
                        </span>
                      </span>
                      <Link href={`/kunder/${r.id}/rediger`} className={buttonClasses("secondary")}>Tag stilling</Link>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
            <Card>
              <SectionTitle>Planlagte besøg, næste 30 dage</SectionTitle>
              {d.plannedNext30.length === 0 ? (
                <p className="text-ink-muted">Ingen planlagte besøg.</p>
              ) : (
                <ul>
                  {d.plannedNext30.map((v) => (
                    <li key={v.id} className="flex items-baseline justify-between gap-3 border-b border-line py-2 last:border-b-0">
                      <Link href={`/kunder/${v.organization_id}`} className="font-semibold text-navy hover:underline">{v.organizations?.name}</Link>
                      <span className="shrink-0 text-sm tabular">{formatDate(v.planned_on)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <Card>
            <SectionTitle>Forslag til kontakt</SectionTitle>
            <p className="-mt-2 mb-2 text-sm text-ink-muted">
              Aktive kunder, der aldrig er besøgt eller er forfaldne. De mest overskredne i forhold til deres klasse står øverst.
            </p>
            <Suggestions rows={d.suggestions} today={d.today} canWrite={user.canWrite} />
          </Card>
          <Card>
            <SectionTitle>Åbne salgsmuligheder</SectionTitle>
            <OpenOpportunities rows={opportunities} today={d.today} />
          </Card>
        </div>
      </div>
    </>
  );
}

type CustomerChoice = { id: string; name: string; mine: boolean };

function Calendar({ d, month, selected, qs, customers }: {
  d: Dashboard;
  month: string;
  selected: string;
  qs: (p: Record<string, string>) => string;
  /** Null when the user may not create tasks (read-only role). */
  customers: CustomerChoice[] | null;
}) {
  const [y, m] = month.split("-").map(Number);
  const first = `${month}-01`;
  const offset = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7; // Monday first
  const start = addDaysIso(first, -offset);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const weeks = Math.ceil((offset + lastDay) / 7);
  const monthName = cap(new Intl.DateTimeFormat("da-DK", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${first}T00:00:00Z`)));

  const on = (date: string) => ({
    visits: d.calendar.visits.filter((v) => v.planned_on === date),
    tasks: d.calendar.tasks.filter((t) => t.due_on === date),
    logs: d.calendar.logs.filter((l) => l.occurred_on === date),
  });
  const sel = on(selected);

  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <h2 className="text-xl">
          Kalender
          <span aria-hidden="true" className="mt-2 block h-[var(--accent-bar-height)] w-[var(--accent-bar-width)] bg-navy" />
        </h2>
        <nav className="flex items-center gap-1" aria-label="Skift måned">
          <Link href={qs({ maaned: shiftMonth(month, -1) })} className={buttonClasses("ghost", "md", "px-2")} aria-label="Forrige måned"><ChevronLeft size={20} aria-hidden /></Link>
          <span className="min-w-36 text-center font-bold text-navy" aria-live="polite">{monthName}</span>
          <Link href={qs({ maaned: shiftMonth(month, 1) })} className={buttonClasses("ghost", "md", "px-2")} aria-label="Næste måned"><ChevronRight size={20} aria-hidden /></Link>
          <Link href={qs({ maaned: d.today.slice(0, 7), dag: d.today })} className={buttonClasses("secondary")}>I dag</Link>
        </nav>
      </div>

      <div className="grid grid-cols-7 gap-1" role="grid" aria-label={monthName}>
        {["Ma", "Ti", "On", "To", "Fr", "Lø", "Sø"].map((w) => (
          <span key={w} className="pb-1 text-center text-xs font-bold tracking-[0.08em] text-ink-muted uppercase" aria-hidden>{w}</span>
        ))}
        {Array.from({ length: weeks * 7 }, (_, i) => {
          const date = addDaysIso(start, i);
          const inMonth = date.slice(0, 7) === month;
          const e = on(date);
          const openTasks = e.tasks.filter((t) => !t.completed_at);
          const late = openTasks.some((t) => t.due_on < d.today);
          const count = e.visits.length + openTasks.length + e.logs.length;
          return (
            <Link
              key={date}
              href={qs({ maaned: date.slice(0, 7), dag: date })}
              scroll={false}
              aria-current={date === selected ? "date" : undefined}
              aria-label={`${formatDate(date)}: ${count === 0 ? "intet" : `${e.visits.length} planlagte besøg, ${openTasks.length} påmindelser, ${e.logs.length} logget`}`}
              className={cn(
                "flex min-h-14 flex-col justify-between rounded-control border p-1.5 hover:bg-row-hover sm:min-h-16",
                date === selected ? "border-navy bg-navy-tint" : "border-transparent bg-white",
                !inMonth && "opacity-50",
              )}
            >
              <span className={cn("self-start text-sm font-semibold tabular", date === d.today && "rounded-full bg-navy px-1.5 text-on-navy")}>
                {Number(date.slice(8))}
              </span>
              <span className="flex flex-wrap gap-0.5" aria-hidden>
                {e.visits.slice(0, 3).map((v) => <span key={v.id} className="h-2 w-2 rounded-full bg-navy" />)}
                {openTasks.slice(0, 3).map((t) => <span key={t.id} className={cn("h-2 w-2 rounded-full", late ? "bg-overdue" : "bg-accent")} />)}
                {e.logs.slice(0, 3).map((l) => <span key={l.id} className="h-2 w-2 rounded-full bg-ink-muted/50" />)}
              </span>
            </Link>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-muted" aria-hidden>
        <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-navy" />Planlagt besøg</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-accent" />Påmindelse</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-overdue" />Forfalden påmindelse</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-ink-muted/50" />Logget kontakt</span>
      </div>

      <div className="mt-6 mb-2 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base">{selected === d.today ? "I dag" : longDate(selected, false)}</h3>
        <div className="flex flex-wrap gap-2">
          <a href="/api/kalender/mine" download className={buttonClasses("ghost")} title="Dine planlagte besøg og åbne opgaver de næste 90 dage, til Outlook, Google eller iPhone">
            <CalendarArrowDown size={18} aria-hidden /> Hent i min kalender
          </a>
          {customers && <NewTaskButton key={selected} date={selected < d.today ? d.today : selected} customers={customers} />}
        </div>
      </div>
      {sel.visits.length + sel.tasks.length + sel.logs.length === 0 ? (
        <p className="text-ink-muted">Intet planlagt eller logget denne dag.</p>
      ) : sel.visits.length + sel.tasks.length === 0 ? null : (
        <ul>
          {sel.visits.map((v) => (
            <li key={v.id} className="flex items-start gap-3 border-b border-line py-2 last:border-b-0">
              <Car size={18} aria-hidden className="mt-1 shrink-0 text-navy" />
              <span><span className="font-semibold">Planlagt besøg</span> · <Link href={`/kunder/${v.organization_id}`} className="text-navy underline">{v.organizations?.name}</Link>
                {v.note && <span className="block text-sm text-ink-muted">{v.note}</span>}</span>
            </li>
          ))}
          {sel.tasks.map((t) => (
            <li key={t.id} className="flex items-start gap-3 border-b border-line py-2 last:border-b-0">
              <Bell size={18} aria-hidden className={cn("mt-1 shrink-0", t.completed_at ? "text-ok" : t.due_on < d.today ? "text-overdue" : "text-accent-text")} />
              <span className={t.completed_at ? "text-ink-muted line-through" : ""}>
                <span className="font-semibold">{taskTypeLabel[t.type]}</span>{t.due_time ? ` kl. ${t.due_time.slice(0, 5)}` : ""}: {t.note} ·{" "}
                {t.organization_id
                  ? <Link href={`/kunder/${t.organization_id}`} className="text-navy underline">{t.organizations?.name}</Link>
                  : <span className="text-ink-muted">Til mig selv</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
      {sel.logs.length > 0 && (
        <details className="mt-2" open={sel.logs.length <= 5}>
          <summary className="min-h-11 cursor-pointer py-2 font-semibold text-navy">
            {sel.logs.length} {sel.logs.length === 1 ? "logget kontakt" : "loggede kontakter"}
          </summary>
          <ul>
              {sel.logs.map((l) => (
            <li key={l.id} className="flex items-start gap-3 border-b border-line py-2 last:border-b-0">
              <History size={18} aria-hidden className="mt-1 shrink-0 text-ink-muted" />
              <span><span className="font-semibold">{interactionTypeLabel[l.type]}</span> (logget) ·{" "}
                <Link href={`/kunder/${l.organization_id}`} className="text-navy underline">{l.organizations?.name}</Link>
                {l.subject && <span className="text-ink-muted"> · {l.subject}</span>}</span>
            </li>
          ))}
          </ul>
        </details>
      )}
      <p className="mt-4 text-sm text-ink-muted">
        Vælg en dag, og tryk Ny opgave for at oprette en påmindelse. Besøg planlægges på kundekortet eller via Forslag til kontakt.
      </p>
    </Card>
  );
}
