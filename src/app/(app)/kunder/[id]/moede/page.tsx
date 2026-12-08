import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { ArrowLeft, CalendarDays } from "lucide-react";
import { LoadingBlock } from "@/components/ui/Loading";
import { PrintButton } from "@/components/ui/PrintButton";
import { getCurrentUser } from "@/lib/auth";
import { getOrganization, listUsers } from "@/lib/data/organizations";
import { getContacts, getPlannedVisits, getTasks, getTimeline } from "@/lib/data/customer-card";
import { getCustomerSalesCases } from "@/lib/data/sales";
import { formatDate, formatMoney, formatNumber, toDanishIsoDate } from "@/lib/format";
import {
  buyingRoleLabel, countryName, interactionTypeLabel, organizationStatusLabel, salesStageLabel, taskTypeLabel, visitStateLabel, type VisitState,
} from "@/i18n/da";

export const metadata: Metadata = { title: "Mødeforberedelse" };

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
  const [, org, users] = await Promise.all([getCurrentUser(), getOrganization(id), listUsers()]);
  if (!org?.id) notFound();
  const [contacts, timeline, tasks, planned, cases] = await Promise.all([
    getContacts(org.id), getTimeline(org.id, 8), getTasks(org.id), getPlannedVisits(org.id), getCustomerSalesCases(org.id),
  ]);
  const today = toDanishIsoDate();
  const nameOf = (userId: string | null) => users.find((u) => u.id === userId)?.full_name ?? "";
  const contactName = (cid: string) => contacts.find((c) => c.id === cid)?.full_name ?? "";
  const activeContacts = contacts.filter((c) => !c.has_left && !c.anonymized_at)
    .sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.full_name.localeCompare(b.full_name, "da"));
  const openTasks = tasks.filter((t) => !t.completed_at);
  const openCases = cases.filter((c) => c.stage !== "closed");
  const currency = org.sales_currency ?? "DKK";
  const address = [org.street, [org.postal_code, org.city].filter(Boolean).join(" "), org.country !== "DK" ? countryName(org.country) : ""]
    .filter(Boolean).join(", ");

  return (
    <article className="mx-auto flex max-w-4xl flex-col gap-5 bg-white print:max-w-none">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Link href={`/kunder/${org.id}`} className="inline-flex min-h-11 items-center gap-2 font-medium text-navy hover:underline">
          <ArrowLeft size={18} aria-hidden /> Tilbage til kundekortet
        </Link>
        <PrintButton />
      </div>

      <header>
        <p className="text-xs font-bold tracking-[0.12em] text-ink-muted uppercase">Mødeforberedelse · {formatDate(today)}</p>
        <h1 className="text-3xl">{org.name}</h1>
        <p className="text-ink-muted">
          {[org.customer_class && `Klasse ${org.customer_class}`, org.status && organizationStatusLabel[org.status], address].filter(Boolean).join(" · ")}
        </p>
      </header>

      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
        <Fact label="Kundeansvarlig">{org.account_manager_name}</Fact>
        <Fact label="Kundenummer">{org.customer_number}</Fact>
        {org.parent_name && <Fact label="Del af koncern">{org.parent_name}</Fact>}
        <Fact label="Telefon">{org.main_phone}</Fact>
        <Fact label="E-mail">{org.general_email}</Fact>
        <Fact label="Salg 12 mdr.">{formatMoney(org.sales_12m_amount, currency)}</Fact>
        <Fact label="Salg 24 mdr.">{formatMoney(org.sales_24m_amount, currency)}</Fact>
        <Fact label="Salg 36 mdr.">{formatMoney(org.sales_36m_amount, currency)}</Fact>
        <Fact label="Købt m³, 12 mdr.">{org.sales_12m_volume_m3 !== null ? `${formatNumber(org.sales_12m_volume_m3)} m³` : ""}</Fact>
        <Fact label="Årligt potentiale">{formatMoney(org.annual_potential_amount, org.annual_potential_currency ?? "DKK")}</Fact>
        <Fact label="Potentiale m³">{org.annual_potential_m3 !== null ? `${formatNumber(org.annual_potential_m3)} m³` : ""}</Fact>
        <Fact label="Sidste fysiske besøg">{formatDate(org.last_physical_visit_on)}</Fact>
        <Fact label="Besøgsstatus">
          {org.visit_state ? visitStateLabel[org.visit_state as VisitState] : ""}
          {org.planned_after_due && org.due_by_class_on ? ` (skulle være besøgt senest ${formatDate(org.due_by_class_on)})` : ""}
        </Fact>
      </dl>

      {org.key_info && (
        <Section title="Vigtigt at vide">
          <p className="whitespace-pre-wrap">{org.key_info}</p>
        </Section>
      )}

      <Section title={`Kontaktpersoner (${activeContacts.length})`}>
        {activeContacts.length === 0 ? <p className="text-ink-muted">Ingen kontaktpersoner.</p> : (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {activeContacts.map((c) => (
              <li key={c.id} className="print-avoid-break">
                <p className="font-semibold">{c.full_name}{c.is_primary && <span className="font-normal text-ink-muted"> · primær</span>}</p>
                <p className="text-sm">{[c.title, c.department, c.buying_role && buyingRoleLabel[c.buying_role]].filter(Boolean).join(" · ")}</p>
                <p className="text-sm">{[c.phone, c.mobile, c.email].filter(Boolean).join(" · ")}</p>
                {c.notes && <p className="text-sm whitespace-pre-wrap text-ink-muted">{c.notes}</p>}
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Seneste kontakt">
        {timeline.items.length === 0 ? <p className="text-ink-muted">Ingen registreret kontakt.</p> : (
          <ol className="flex flex-col gap-3">
            {timeline.items.map((i) => {
              const who = i.interaction_contacts.map((ic) => contactName(ic.contact_id)).filter(Boolean).join(", ");
              return (
                <li key={i.id} className="print-avoid-break">
                  <p className="text-sm">
                    <span className="font-semibold">{formatDate(i.occurred_on)} · {interactionTypeLabel[i.type]}</span>
                    {who && <> · med {who}</>}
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
        <Section title={`Åbne salgssager (${openCases.length})`}>
          {openCases.length === 0 ? <p className="text-ink-muted">Ingen.</p> : (
            <ul className="flex flex-col gap-2">
              {openCases.map((c) => (
                <li key={c.id}>
                  <p className="font-semibold">{c.title}</p>
                  <p className="text-sm">
                    {[salesStageLabel[c.stage], formatMoney(c.amount, c.currency), c.expected_close_date && `forventet lukket ${formatDate(c.expected_close_date)}`]
                      .filter(Boolean).join(" · ")}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Section>
        <Section title="Planlagt og påmindelser">
          {planned.length === 0 && openTasks.length === 0 ? <p className="text-ink-muted">Intet planlagt.</p> : (
            <ul className="flex flex-col gap-2">
              {planned.map((p) => (
                <li key={p.id} className="flex gap-2">
                  <CalendarDays size={16} aria-hidden className="mt-1 shrink-0" />
                  <span>Besøg {formatDate(p.planned_on)}{p.note ? ` – ${p.note}` : ""}</span>
                </li>
              ))}
              {openTasks.map((t) => (
                <li key={t.id}>
                  <span className={t.due_on < today ? "font-semibold text-overdue" : ""}>{formatDate(t.due_on)}</span> · {taskTypeLabel[t.type]}
                  {t.note ? `: ${t.note}` : ""}
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>

      <Section title="Noter fra mødet">
        <div aria-hidden className="flex flex-col">
          {Array.from({ length: 8 }, (_, i) => <div key={i} className="h-9 border-b border-line" />)}
        </div>
      </Section>
    </article>
  );
}
