import Link from "next/link";
import { Suspense } from "react";
import { CalendarArrowDown, Car, ChevronLeft, ChevronRight, History } from "lucide-react";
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
import { ShowMore } from "@/components/dashboard/ShowMore";
import { CalendarDayLink } from "@/components/dashboard/CalendarDayLink";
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
  const missing = d.kpis.overdue + d.kpis.neverVisited;

  // Layout: one grid. On wide screens: actions, key figures, "Min dag" + calendar, three boxes.
  // On phones the order is actions, "Min dag", key figures, calendar, three boxes (order-*).
  return (
    <>
      <PageHeader
        eyebrow={t.eyebrow}
        title={t.title}
        actions={
          <div className="flex rounded-control border border-line bg-white p-1" role="group" aria-label={t.scopeLabel}>
            {(["mine", "alle"] as const).map((s) => (
              <Link key={s} href={s === "alle" ? "?vis=alle" : "?"} aria-current={scope === s ? "true" : undefined}
                className={cn("inline-flex min-h-10 items-center rounded-[6px] px-4 font-semibold", scope === s ? "bg-navy text-on-navy" : "text-navy hover:bg-navy-tint")}>
                {s === "mine" ? t.mine : t.all}
              </Link>
            ))}
          </div>
        }
      >
        <p className="mt-3 text-ink-muted">{longDate(f, today)}</p>
      </PageHeader>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="order-1 flex flex-wrap gap-2 *:grow sm:*:grow-0 lg:order-none lg:col-span-2" role="group" aria-label={t.actions}>
          {user.canWrite && <LogInteractionButton key={`log-${selected}`} date={selected > d.today ? d.today : selected} customers={customers} />}
          {user.canWrite && <NewTaskButton key={`task-${selected}`} date={selected < d.today ? d.today : selected} customers={customers} />}
          <a href="/api/kalender/mine" download className={buttonClasses("ghost")} title={t.downloadCalendarTitle}>
            <CalendarArrowDown size={18} aria-hidden /> {t.downloadCalendar}
          </a>
        </div>

        <div className="order-3 lg:order-none lg:col-span-2">
          <KpiRow>
            <KpiTile label={t.missingVisits} value={<span className={missing ? "text-overdue" : ""}>{missing}</span>}
              note={t.missingNote(d.kpis.overdue, d.kpis.neverVisited)} />
            <KpiTile label={t.tasksToday} value={d.kpis.tasksToday}
              note={d.kpis.tasksLate ? <span className="font-semibold text-overdue">{t.tasksLate(d.kpis.tasksLate)}</span> : t.noneLate} />
            <KpiTile label={t.openOpportunities} value={<span className="text-xl sm:text-2xl">{money(f, d.kpis.opportunityValue)}</span>}
              note={t.oppNote(d.kpis.openOpportunities, d.kpis.openLeads)} />
            <KpiTile label={t.wonIn(today.slice(0, 4))} value={d.kpis.won}
              note={t.wonNote(money(f, d.kpis.wonValue), d.kpis.lost, d.kpis.cancelled)} />
          </KpiRow>
        </div>

        <MyDay d={d} selected={selected} qs={qs} canWrite={user.canWrite} m={m} f={f} />
        <Calendar d={d} month={month} selected={selected} qs={qs} m={m} f={f} />

        <div className="order-5 grid grid-cols-1 items-start gap-6 md:grid-cols-2 lg:order-none lg:col-span-2 xl:grid-cols-3 *:min-w-0">
          <Card>
            <SectionTitle>{t.suggestions}</SectionTitle>
            <p className="-mt-2 mb-2 text-sm text-ink-muted">{t.suggestionsNote}</p>
            <Suggestions rows={d.suggestions} today={d.today} canWrite={user.canWrite} />
          </Card>
          <Card>
            <SectionTitle>{t.planned30}</SectionTitle>
            <p className="-mt-2 mb-2 text-sm text-ink-muted">{t.planned30Note}</p>
            {d.plannedNext30.length === 0 ? (
              <p className="text-ink-muted">{t.noPlanned}</p>
            ) : (
              <ShowMore>
                {d.plannedNext30.map((v) => (
                  <li key={v.id} className="flex items-baseline justify-between gap-3 border-b border-line py-3 last:border-b-0">
                    <Link href={`/kunder/${v.organization_id}`} className="min-w-0 font-semibold break-words text-navy hover:underline">{v.organizations?.name}</Link>
                    <span className="shrink-0 text-sm text-ink-muted tabular">{f.date(v.planned_on)}</span>
                  </li>
                ))}
              </ShowMore>
            )}
          </Card>
          <Card className="md:col-span-2 xl:col-span-1">
            <SectionTitle>{t.openOpportunities}</SectionTitle>
            <OpenOpportunities rows={opportunities} today={d.today} />
          </Card>
        </div>
      </div>
    </>
  );
}

type ViewProps = { d: Dashboard; selected: string; qs: (p: Record<string, string>) => string; m: Messages; f: Formatters };

const eventsOn = (d: Dashboard, date: string) => ({
  visits: d.calendar.visits.filter((v) => v.planned_on === date),
  // Open reminders first, then by time of day
  tasks: d.calendar.tasks.filter((x) => x.due_on === date)
    .sort((a, b) => Number(Boolean(a.completed_at)) - Number(Boolean(b.completed_at)) || (a.due_time ?? "99").localeCompare(b.due_time ?? "99")),
  logs: d.calendar.logs.filter((l) => l.occurred_on === date),
});

/** "Min dag": the chosen day. On today also overdue reminders and visits to reconsider. */
function MyDay({ d, selected, qs, canWrite, m, f }: ViewProps & { canWrite: boolean }) {
  const t = m.today;
  const isToday = selected === d.today;
  const sel = eventsOn(d, selected);
  const late = isToday ? d.tasks.filter((x) => x.due_on < d.today) : [];
  const sub = "mt-5 mb-1 text-base first-of-type:mt-0";
  return (
    <section id="min-dag" aria-labelledby="min-dag-title" className="order-2 scroll-mt-4 rounded-card border border-line bg-white p-5 md:p-6 lg:order-none">
      <SectionTitle id="min-dag-title">{t.myDay}</SectionTitle>

      {late.length > 0 && (
        <>
          <h3 className={cn(sub, "text-overdue!")}>{t.lateTasks(late.length)}</h3>
          <DashboardTasks tasks={late as never} today={d.today} canWrite={canWrite} limit={5} more={t.showAllLate(late.length)} />
        </>
      )}

      <h3 className={sub}>{isToday ? t.title : longDate(f, selected, false)}</h3>
      {sel.visits.length + sel.tasks.length === 0 ? (
        <p className="text-ink-muted">{isToday ? t.nothingToday : t.nothingThisDay}</p>
      ) : (
        <>
          {sel.visits.length > 0 && (
            <ul>
              {sel.visits.map((v) => (
                <li key={v.id} className="flex items-start gap-3 border-b border-line py-3 last:border-b-0">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-control bg-navy-tint text-navy" aria-hidden><Car size={20} /></span>
                  <span className="min-w-0">
                    <span className="block font-semibold">{t.plannedVisit}</span>
                    <span className="text-sm"><Link href={`/kunder/${v.organization_id}`} className="text-navy underline">{v.organizations?.name}</Link>
                      {v.note && <span className="text-ink-muted"> · {v.note}</span>}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
          {sel.tasks.length > 0 && <DashboardTasks tasks={sel.tasks as never} today={d.today} canWrite={canWrite} limit={5} />}
        </>
      )}

      {sel.logs.length > 0 && (
        <details className="mt-3" open={sel.logs.length <= 3}>
          <summary className="min-h-11 cursor-pointer py-2 font-semibold text-navy">{t.logs(sel.logs.length)}</summary>
          <ul>
            {sel.logs.map((l) => (
              <li key={l.id} className="flex items-start gap-3 border-b border-line py-2 last:border-b-0">
                <History size={18} aria-hidden className="mt-1 shrink-0 text-ink-muted" />
                <span><span className="font-semibold">{m.labels.interactionType[l.type]}</span>{t.logged} ·{" "}
                  <Link href={`/kunder/${l.organization_id}`} className="text-navy underline">{l.organizations?.name}</Link>
                  {l.subject && <span className="text-ink-muted"> · {l.subject}</span>}</span>
              </li>
            ))}
          </ul>
        </details>
      )}

      {isToday && d.reviews.length > 0 && (
        <>
          <h3 className={sub}>{t.review}</h3>
          <ul>
            {d.reviews.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-3 last:border-b-0">
                <span className="min-w-0">
                  <Link href={`/kunder/${r.id}`} className="font-semibold text-navy underline">{r.name}</Link>
                  <span className="block text-sm text-ink-muted">
                    {t.noFixedVisits}{r.visit_exemption_reason && ` · ${m.labels.visitExemptionReason[r.visit_exemption_reason]}`} · {t.since(f.date(r.visit_review_on))}
                  </span>
                </span>
                <Link href={`/kunder/${r.id}/rediger`} className={buttonClasses("secondary")}>{t.decide}</Link>
              </li>
            ))}
          </ul>
        </>
      )}

      {!isToday && (
        <p className="mt-4">
          <Link href={qs({ maaned: d.today.slice(0, 7), dag: d.today })} scroll={false} className="inline-flex min-h-11 items-center font-semibold text-navy underline">{t.backToToday}</Link>
        </p>
      )}
    </section>
  );
}

/** Compact month calendar. Choosing a day shows it under "Min dag". */
function Calendar({ d, month, selected, qs, m: messages, f }: ViewProps & { month: string }) {
  const t = messages.today;
  const [y, m] = month.split("-").map(Number);
  const first = `${month}-01`;
  const offset = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7; // Monday first
  const start = addDaysIso(first, -offset);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const weeks = Math.ceil((offset + lastDay) / 7);
  const monthName = cap(new Intl.DateTimeFormat(intlLocale[f.locale], { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${first}T00:00:00Z`)));

  return (
    <section aria-labelledby="kalender-title" className="order-4 rounded-card border border-line bg-white p-5 md:p-6 lg:order-none">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <h2 id="kalender-title" className="text-xl">
          {t.calendar}
          <span aria-hidden="true" className="mt-2 block h-[var(--accent-bar-height)] w-[var(--accent-bar-width)] bg-navy" />
        </h2>
        <nav className="flex items-center" aria-label={t.changeMonth}>
          <Link href={qs({ maaned: shiftMonth(month, -1) })} scroll={false} className={buttonClasses("ghost", "md", "px-2!")} aria-label={t.previousMonth}><ChevronLeft size={20} aria-hidden /></Link>
          <span className="min-w-32 text-center font-bold text-navy" aria-live="polite">{monthName}</span>
          <Link href={qs({ maaned: shiftMonth(month, 1) })} scroll={false} className={buttonClasses("ghost", "md", "px-2!")} aria-label={t.nextMonth}><ChevronRight size={20} aria-hidden /></Link>
        </nav>
      </div>

      <div className="grid grid-cols-7 gap-1" role="grid" aria-label={monthName}>
        {t.weekdays.map((w) => (
          <span key={w} className="pb-1 text-center text-xs font-bold tracking-[0.08em] text-ink-muted uppercase" aria-hidden>{w}</span>
        ))}
        {Array.from({ length: weeks * 7 }, (_, i) => {
          const date = addDaysIso(start, i);
          const inMonth = date.slice(0, 7) === month;
          const e = eventsOn(d, date);
          const openTasks = e.tasks.filter((x) => !x.completed_at);
          const late = openTasks.some((x) => x.due_on < d.today);
          const dots = [
            ...e.visits.map((v) => ({ key: v.id, cls: "bg-navy" })),
            ...openTasks.map((x) => ({ key: x.id, cls: late ? "bg-overdue" : "bg-accent" })),
            ...e.logs.map((l) => ({ key: l.id, cls: "bg-ink-muted/50" })),
          ].slice(0, 4);
          const count = e.visits.length + openTasks.length + e.logs.length;
          return (
            <CalendarDayLink
              key={date}
              href={qs({ maaned: date.slice(0, 7), dag: date })}
              aria-current={date === selected ? "date" : undefined}
              aria-label={`${f.date(date)}: ${count === 0 ? t.dayNothing : t.daySummary(e.visits.length, openTasks.length, e.logs.length)}`}
              className={cn(
                "flex min-h-11 flex-col items-center justify-between rounded-control border p-1 hover:bg-row-hover",
                date === selected ? "border-navy bg-navy-tint" : "border-transparent bg-white",
                !inMonth && "opacity-50",
              )}
            >
              <span className={cn("text-sm font-semibold tabular", date === d.today && "rounded-full bg-navy px-1.5 text-on-navy")}>
                {Number(date.slice(8))}
              </span>
              <span className="flex gap-0.5" aria-hidden>
                {dots.map((x) => <span key={x.key} className={cn("h-1.5 w-1.5 rounded-full", x.cls)} />)}
              </span>
            </CalendarDayLink>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-muted" aria-hidden>
        <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-navy" />{t.legendVisit}</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-accent" />{t.legendTask}</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-overdue" />{t.legendLate}</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-ink-muted/50" />{t.legendLog}</span>
      </div>
      <p className="mt-2 text-sm text-ink-muted">{t.calendarHint}</p>
    </section>
  );
}
