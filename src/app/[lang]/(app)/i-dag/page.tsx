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
import { LogInteractionButton } from "@/components/dashboard/LogInteractionButton";
import { listCustomerChoices } from "@/lib/data/organizations";
import { Suggestions } from "@/components/dashboard/Suggestions";
import { OpenOpportunities } from "@/components/sales/OpenOpportunities";
import { getOpenOpportunities } from "@/lib/data/sales";
import { getCurrentUser } from "@/lib/auth";
import { getDashboard, type Dashboard, type Scope } from "@/lib/data/dashboard";
import { addDaysIso, toDanishIsoDate, type Formatters } from "@/lib/format";
import { getFormat, getMessages } from "@/i18n/server";
import { intlLocale } from "@/i18n/locales";
import type { Messages } from "@/i18n/messages";

export async function generateMetadata() {
  return { title: (await getMessages()).today.title };
}

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function TodayPage({ searchParams }: { searchParams: SearchParams }) {
  const t = (await getMessages()).today;
  return (
    <Suspense fallback={<><PageHeader eyebrow={t.eyebrow} title={t.title} /><LoadingBlock /></>}>
      <Today searchParams={searchParams} />
    </Suspense>
  );
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const longDate = (f: Formatters, iso: string, withYear = true) =>
  cap(new Intl.DateTimeFormat(intlLocale[f.locale], { weekday: "long", day: "numeric", month: "long", ...(withYear ? { year: "numeric" } : {}), timeZone: "UTC" })
    .format(new Date(`${iso}T00:00:00Z`)));
const shiftMonth = (month: string, delta: number) => {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
};

function money(f: Formatters, list: { currency: string; amount: number }[]) {
  if (list.length === 0) return f.money(0, "DKK");
  return list.map((x) => f.money(x.amount, x.currency)).join(" + ");
}

async function Today({ searchParams }: { searchParams: SearchParams }) {
  const [sp, user, m, f] = await Promise.all([searchParams, getCurrentUser(), getMessages(), getFormat()]);
  const t = m.today;
  const { date: formatDate } = f;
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
        eyebrow={t.eyebrow}
        title={t.title}
        actions={
          <div className="flex flex-wrap items-center justify-end gap-3">
            {user.canWrite && <LogInteractionButton customers={customers} />}
            <div className="flex rounded-control border border-line bg-white p-1" role="group" aria-label={t.scopeLabel}>
              {(["mine", "alle"] as const).map((s) => (
                <Link key={s} href={s === "alle" ? "?vis=alle" : "?"} aria-current={scope === s ? "true" : undefined}
                  className={cn("inline-flex min-h-10 items-center rounded-[6px] px-4 font-semibold", scope === s ? "bg-navy text-on-navy" : "text-navy hover:bg-navy-tint")}>
                  {s === "mine" ? t.mine : t.all}
                </Link>
              ))}
            </div>
          </div>
        }
      >
        <p className="mt-3 text-ink-muted">{longDate(f, today)}</p>
      </PageHeader>

      <div className="flex flex-col gap-6">
        <KpiRow columns={5}>
          <KpiTile label={t.overdueVisits} value={<span className={d.kpis.overdue ? "text-overdue" : ""}>{d.kpis.overdue}</span>} />
          <KpiTile label={t.neverVisited} value={<span className={d.kpis.neverVisited ? "text-overdue" : ""}>{d.kpis.neverVisited}</span>} note={t.activeCustomers} />
          <KpiTile label={t.tasksToday} value={d.kpis.tasksToday}
            note={d.kpis.tasksLate ? <span className="font-semibold text-overdue">{t.tasksLate(d.kpis.tasksLate)}</span> : t.noneLate} />
          <KpiTile label={t.openOpportunities} value={<span className="text-xl sm:text-2xl">{money(f, d.kpis.opportunityValue)}</span>}
            note={t.oppNote(d.kpis.openOpportunities, d.kpis.openLeads)} />
          <KpiTile label={t.wonIn(today.slice(0, 4))} value={d.kpis.won}
            note={t.wonNote(money(f, d.kpis.wonValue), d.kpis.lost, d.kpis.cancelled)} />
        </KpiRow>

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <Calendar d={d} month={month} selected={selected} qs={qs} customers={user.canWrite ? customers : null} m={m} f={f} />
          <div className="flex flex-col gap-6">
            <Card>
              <SectionTitle>{t.reminders}</SectionTitle>
              <p className="-mt-2 mb-2 text-sm text-ink-muted">{t.remindersNote}</p>
              <DashboardTasks tasks={d.tasks as never} today={d.today} canWrite={user.canWrite} />
            </Card>
            {d.reviews.length > 0 && (
              <Card>
                <SectionTitle>{t.review}</SectionTitle>
                <p className="-mt-2 mb-2 text-sm text-ink-muted">{t.reviewNote}</p>
                <ul>
                  {d.reviews.map((r) => (
                    <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-2 last:border-b-0">
                      <span>
                        <Link href={`/kunder/${r.id}`} className="font-semibold text-navy underline">{r.name}</Link>
                        <span className="block text-sm text-ink-muted">
                          {r.visit_exemption_reason && m.labels.visitExemptionReason[r.visit_exemption_reason]} · {t.since(formatDate(r.visit_review_on))}
                        </span>
                      </span>
                      <Link href={`/kunder/${r.id}/rediger`} className={buttonClasses("secondary")}>{t.decide}</Link>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
            <Card>
              <SectionTitle>{t.planned30}</SectionTitle>
              {d.plannedNext30.length === 0 ? (
                <p className="text-ink-muted">{t.noPlanned}</p>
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
            <SectionTitle>{t.suggestions}</SectionTitle>
            <p className="-mt-2 mb-2 text-sm text-ink-muted">
              {t.suggestionsNote}
            </p>
            <Suggestions rows={d.suggestions} today={d.today} canWrite={user.canWrite} />
          </Card>
          <Card>
            <SectionTitle>{t.openOpportunities}</SectionTitle>
            <OpenOpportunities rows={opportunities} today={d.today} />
          </Card>
        </div>
      </div>
    </>
  );
}

type CustomerChoice = { id: string; name: string; mine: boolean };

function Calendar({ d, month, selected, qs, customers, m: messages, f }: {
  m: Messages;
  f: Formatters;
  d: Dashboard;
  month: string;
  selected: string;
  qs: (p: Record<string, string>) => string;
  /** Null when the user may not create tasks (read-only role). */
  customers: CustomerChoice[] | null;
}) {
  const t = messages.today;
  const { date: formatDate } = f;
  const [y, m] = month.split("-").map(Number);
  const first = `${month}-01`;
  const offset = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7; // Monday first
  const start = addDaysIso(first, -offset);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const weeks = Math.ceil((offset + lastDay) / 7);
  const monthName = cap(new Intl.DateTimeFormat(intlLocale[f.locale], { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${first}T00:00:00Z`)));

  const on = (date: string) => ({
    visits: d.calendar.visits.filter((v) => v.planned_on === date),
    tasks: d.calendar.tasks.filter((x) => x.due_on === date),
    logs: d.calendar.logs.filter((l) => l.occurred_on === date),
  });
  const sel = on(selected);

  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <h2 className="text-xl">
          {t.calendar}
          <span aria-hidden="true" className="mt-2 block h-[var(--accent-bar-height)] w-[var(--accent-bar-width)] bg-navy" />
        </h2>
        <nav className="flex items-center gap-1" aria-label={t.changeMonth}>
          <Link href={qs({ maaned: shiftMonth(month, -1) })} className={buttonClasses("ghost", "md", "px-2")} aria-label={t.previousMonth}><ChevronLeft size={20} aria-hidden /></Link>
          <span className="min-w-36 text-center font-bold text-navy" aria-live="polite">{monthName}</span>
          <Link href={qs({ maaned: shiftMonth(month, 1) })} className={buttonClasses("ghost", "md", "px-2")} aria-label={t.nextMonth}><ChevronRight size={20} aria-hidden /></Link>
          <Link href={qs({ maaned: d.today.slice(0, 7), dag: d.today })} className={buttonClasses("secondary")}>{t.title}</Link>
        </nav>
      </div>

      <div className="grid grid-cols-7 gap-1" role="grid" aria-label={monthName}>
        {t.weekdays.map((w) => (
          <span key={w} className="pb-1 text-center text-xs font-bold tracking-[0.08em] text-ink-muted uppercase" aria-hidden>{w}</span>
        ))}
        {Array.from({ length: weeks * 7 }, (_, i) => {
          const date = addDaysIso(start, i);
          const inMonth = date.slice(0, 7) === month;
          const e = on(date);
          const openTasks = e.tasks.filter((x) => !x.completed_at);
          const late = openTasks.some((x) => x.due_on < d.today);
          const count = e.visits.length + openTasks.length + e.logs.length;
          return (
            <Link
              key={date}
              href={qs({ maaned: date.slice(0, 7), dag: date })}
              scroll={false}
              aria-current={date === selected ? "date" : undefined}
              aria-label={`${formatDate(date)}: ${count === 0 ? t.dayNothing : t.daySummary(e.visits.length, openTasks.length, e.logs.length)}`}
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
                {openTasks.slice(0, 3).map((x) => <span key={x.id} className={cn("h-2 w-2 rounded-full", late ? "bg-overdue" : "bg-accent")} />)}
                {e.logs.slice(0, 3).map((l) => <span key={l.id} className="h-2 w-2 rounded-full bg-ink-muted/50" />)}
              </span>
            </Link>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-muted" aria-hidden>
        <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-navy" />{t.legendVisit}</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-accent" />{t.legendTask}</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-overdue" />{t.legendLate}</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-ink-muted/50" />{t.legendLog}</span>
      </div>

      <div className="mt-6 mb-2 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base">{selected === d.today ? t.title : longDate(f, selected, false)}</h3>
        <div className="flex flex-wrap gap-2">
          <a href="/api/kalender/mine" download className={buttonClasses("ghost")} title={t.downloadCalendarTitle}>
            <CalendarArrowDown size={18} aria-hidden /> {t.downloadCalendar}
          </a>
          {customers && <NewTaskButton key={selected} date={selected < d.today ? d.today : selected} customers={customers} />}
        </div>
      </div>
      {sel.visits.length + sel.tasks.length + sel.logs.length === 0 ? (
        <p className="text-ink-muted">{t.nothingThisDay}</p>
      ) : sel.visits.length + sel.tasks.length === 0 ? null : (
        <ul>
          {sel.visits.map((v) => (
            <li key={v.id} className="flex items-start gap-3 border-b border-line py-2 last:border-b-0">
              <Car size={18} aria-hidden className="mt-1 shrink-0 text-navy" />
              <span><span className="font-semibold">{t.plannedVisit}</span> · <Link href={`/kunder/${v.organization_id}`} className="text-navy underline">{v.organizations?.name}</Link>
                {v.note && <span className="block text-sm text-ink-muted">{v.note}</span>}</span>
            </li>
          ))}
          {sel.tasks.map((x) => (
            <li key={x.id} className="flex items-start gap-3 border-b border-line py-2 last:border-b-0">
              <Bell size={18} aria-hidden className={cn("mt-1 shrink-0", x.completed_at ? "text-ok" : x.due_on < d.today ? "text-overdue" : "text-accent-text")} />
              <span className={x.completed_at ? "text-ink-muted line-through" : ""}>
                <span className="font-semibold">{messages.labels.taskType[x.type]}</span>{x.due_time ? t.at(x.due_time.slice(0, 5)) : ""}: {x.note} ·{" "}
                {x.organization_id
                  ? <Link href={`/kunder/${x.organization_id}`} className="text-navy underline">{x.organizations?.name}</Link>
                  : <span className="text-ink-muted">{t.forMe}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
      {sel.logs.length > 0 && (
        <details className="mt-2" open={sel.logs.length <= 5}>
          <summary className="min-h-11 cursor-pointer py-2 font-semibold text-navy">
            {t.logs(sel.logs.length)}
          </summary>
          <ul>
              {sel.logs.map((l) => (
            <li key={l.id} className="flex items-start gap-3 border-b border-line py-2 last:border-b-0">
              <History size={18} aria-hidden className="mt-1 shrink-0 text-ink-muted" />
              <span><span className="font-semibold">{messages.labels.interactionType[l.type]}</span>{t.logged} ·{" "}
                <Link href={`/kunder/${l.organization_id}`} className="text-navy underline">{l.organizations?.name}</Link>
                {l.subject && <span className="text-ink-muted"> · {l.subject}</span>}</span>
            </li>
          ))}
          </ul>
        </details>
      )}
      <p className="mt-4 text-sm text-ink-muted">
        {t.calendarHint}
      </p>
    </Card>
  );
}
