import Link from "next/link";
import { listCompetitors } from "@/lib/data/competitors";
import { competitorValues, competitorWords, describeCompetitors } from "@/domain/organizations/competitors";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { ArrowLeft, CalendarDays } from "lucide-react";
import { LoadingBlock } from "@/components/ui/Loading";
import { PrintButton } from "@/components/ui/PrintButton";
import { getCurrentUser } from "@/lib/auth";
import { getOrganization, listUsers } from "@/lib/data/organizations";
import { getContacts, getPlannedVisits, getTasks, getTimeline } from "@/lib/data/customer-card";
import { getCustomerSalesCases } from "@/lib/data/sales";
import { toDanishIsoDate } from "@/lib/format";
import type { VisitState } from "@/i18n/da/labels";
import { countryName } from "@/i18n/messages";
import { getFormat, getMessages } from "@/i18n/server";
import { intlLocale } from "@/i18n/locales";

export async function generateMetadata() {
  return { title: (await getMessages()).card.meeting.title };
}

type Params = Promise<{ id: string }>;

/**
 * "Mødeforberedelse": everything about the customer on one or two printed pages.
 * Print or save as PDF from the browser. Menus and buttons are hidden when printing.
 */
export default function MeetingPrepPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<LoadingBlock />}>
      <MeetingPrep params={params} />
    </Suspense>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  const empty = children === null || children === undefined || children === "";
  return (
    <div>
      <dt className="text-xs font-bold tracking-[0.08em] text-ink-muted uppercase">{label}</dt>
      <dd className="break-words">{empty ? "–" : children}</dd>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="print-avoid-break border-t border-line pt-4">
      <h2 className="mb-3 text-lg">{title}</h2>
      {children}
    </section>
  );
}

async function MeetingPrep({ params }: { params: Params }) {
  const { id } = await params;
  const [, org, users, m, f] = await Promise.all([getCurrentUser(), getOrganization(id), listUsers(), getMessages(), getFormat()]);
  const t = m.card.meeting;
  const l = m.labels;
  const { date: formatDate, money: formatMoney, number: formatNumber } = f;
  if (!org?.id) notFound();
  const [contacts, timeline, tasks, planned, cases, competitorList] = await Promise.all([
    getContacts(org.id), getTimeline(org.id, 8), getTasks(org.id), getPlannedVisits(org.id), getCustomerSalesCases(org.id), listCompetitors(),
  ]);
  const today = toDanishIsoDate();
  const nameOf = (userId: string | null) => users.find((u) => u.id === userId)?.full_name ?? "";
  const contactName = (cid: string) => contacts.find((c) => c.id === cid)?.full_name ?? "";
  const activeContacts = contacts.filter((c) => !c.has_left && !c.anonymized_at)
    .sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.full_name.localeCompare(b.full_name, intlLocale[f.locale]));
  const openTasks = tasks.filter((t) => !t.completed_at);
  const openCases = cases.filter((c) => c.stage !== "closed");
  const currency = org.sales_currency ?? "DKK";
  const address = [org.street, [org.postal_code, org.city].filter(Boolean).join(" "), org.country !== "DK" ? countryName(m, org.country) : ""]
    .filter(Boolean).join(", ");

  return (
    <article className="mx-auto flex max-w-4xl flex-col gap-5 bg-white print:max-w-none">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Link href={`/kunder/${org.id}`} className="inline-flex min-h-11 items-center gap-2 font-medium text-navy hover:underline">
          <ArrowLeft size={18} aria-hidden /> {t.back}
        </Link>
        <PrintButton />
      </div>

      <header>
        <p className="text-xs font-bold tracking-[0.12em] text-ink-muted uppercase">{t.heading(formatDate(today))}</p>
        <h1 className="text-3xl">{org.name}</h1>
        <p className="text-ink-muted">
          {[org.customer_class && t.classOption(org.customer_class), org.status && l.organizationStatus[org.status], address].filter(Boolean).join(" · ")}
        </p>
      </header>

      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
        <Fact label={t.manager}>{org.account_manager_name}</Fact>
        <Fact label={t.customerNumber}>{org.customer_number}</Fact>
        {org.parent_name && <Fact label={t.partOfGroup}>{org.parent_name}</Fact>}
        <Fact label={t.phone}>{org.main_phone}</Fact>
        <Fact label={t.email}>{org.general_email}</Fact>
        <Fact label={t.sales12}>{formatMoney(org.sales_12m_amount, currency)}</Fact>
        <Fact label={t.sales24}>{formatMoney(org.sales_24m_amount, currency)}</Fact>
        <Fact label={t.sales36}>{formatMoney(org.sales_36m_amount, currency)}</Fact>
        <Fact label={t.boughtM3}>{org.sales_12m_volume_m3 !== null ? `${formatNumber(org.sales_12m_volume_m3)} m³` : ""}</Fact>
        <Fact label={t.potential}>{formatMoney(org.annual_potential_amount, org.annual_potential_currency ?? "DKK")}</Fact>
        <Fact label={t.potentialM3}>{org.annual_potential_m3 !== null ? `${formatNumber(org.annual_potential_m3)} m³` : ""}</Fact>
        <Fact label={t.lastPhysical}>{formatDate(org.last_physical_visit_on)}</Fact>
        <Fact label={t.visitStatus}>
          {org.visit_state ? l.visitState[org.visit_state as VisitState] : ""}
          {org.planned_after_due && org.due_by_class_on ? t.dueBy(formatDate(org.due_by_class_on)) : ""}
        </Fact>
      </dl>

      {org.key_info && (
        <Section title={t.important}>
          <p className="whitespace-pre-wrap">{org.key_info}</p>
        </Section>
      )}

      <Section title={m.competitors.title}>
        <p className={org.competitor_status === null ? "text-ink-muted" : undefined}>
          {describeCompetitors(competitorValues(org), competitorList, competitorWords(m))}
        </p>
        {org.current_suppliers && <p className="mt-1 text-sm whitespace-pre-wrap text-ink-muted">{org.current_suppliers}</p>}
      </Section>

      <Section title={t.contacts(activeContacts.length)}>
        {activeContacts.length === 0 ? <p className="text-ink-muted">{t.noContacts}</p> : (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {activeContacts.map((c) => (
              <li key={c.id} className="print-avoid-break">
                <p className="font-semibold">{c.full_name}{c.is_primary && <span className="font-normal text-ink-muted">{t.primary}</span>}</p>
                <p className="text-sm">{[c.title, c.department, c.buying_role && l.buyingRole[c.buying_role]].filter(Boolean).join(" · ")}</p>
                <p className="text-sm">{[c.phone, c.mobile, c.email].filter(Boolean).join(" · ")}</p>
                {c.notes && <p className="text-sm whitespace-pre-wrap text-ink-muted">{c.notes}</p>}
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title={t.recent}>
        {timeline.items.length === 0 ? <p className="text-ink-muted">{t.noRecent}</p> : (
          <ol className="flex flex-col gap-3">
            {timeline.items.map((i) => {
              const who = i.interaction_contacts.map((ic) => contactName(ic.contact_id)).filter(Boolean).join(", ");
              return (
                <li key={i.id} className="print-avoid-break">
                  <p className="text-sm">
                    <span className="font-semibold">{formatDate(i.occurred_on)} · {l.interactionType[i.type]}</span>
                    {who && t.with(who)}
                    {nameOf(i.owner_id) && <span className="text-ink-muted"> · {nameOf(i.owner_id)}</span>}
                  </p>
                  {i.subject && <p className="font-semibold">{i.subject}</p>}
                  {i.summary && <p className="line-clamp-6 whitespace-pre-wrap print:line-clamp-none">{i.summary}</p>}
                </li>
              );
            })}
          </ol>
        )}
      </Section>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Section title={t.openCases(openCases.length)}>
          {openCases.length === 0 ? <p className="text-ink-muted">{t.none}</p> : (
            <ul className="flex flex-col gap-2">
              {openCases.map((c) => (
                <li key={c.id}>
                  <p className="font-semibold">{c.title}</p>
                  <p className="text-sm">
                    {[l.salesStage[c.stage], formatMoney(c.amount, c.currency), c.expected_close_date && m.sales.expectedCloseLower(formatDate(c.expected_close_date))]
                      .filter(Boolean).join(" · ")}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Section>
        <Section title={t.plannedAndTasks}>
          {planned.length === 0 && openTasks.length === 0 ? <p className="text-ink-muted">{t.nothingPlanned}</p> : (
            <ul className="flex flex-col gap-2">
              {planned.map((p) => (
                <li key={p.id} className="flex gap-2">
                  <CalendarDays size={16} aria-hidden className="mt-1 shrink-0" />
                  <span>{t.visit(formatDate(p.planned_on))}{p.note ? ` – ${p.note}` : ""}</span>
                </li>
              ))}
              {openTasks.map((task) => (
                <li key={task.id}>
                  <span className={task.due_on < today ? "font-semibold text-overdue" : ""}>{formatDate(task.due_on)}</span> · {l.taskType[task.type]}
                  {task.note ? `: ${task.note}` : ""}
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>

      <Section title={t.notes}>
        <div aria-hidden className="flex flex-col">
          {Array.from({ length: 8 }, (_, i) => <div key={i} className="h-9 border-b border-line" />)}
        </div>
      </Section>
    </article>
  );
}
