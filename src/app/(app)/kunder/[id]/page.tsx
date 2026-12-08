import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { ArrowLeft, Download, ExternalLink, Pencil, Printer } from "lucide-react";
import { ButtonLink, buttonClasses } from "@/components/ui/Button";
import { ClassBadge, OrganizationStatusBadge } from "@/components/ui/Badge";
import { Card, SectionTitle } from "@/components/ui/Card";
import { LoadingBlock } from "@/components/ui/Loading";
import { Notice } from "@/components/ui/Notice";
import { PageHeader } from "@/components/ui/PageHeader";
import { DeleteOrganizationButton } from "@/components/organizations/DeleteOrganizationButton";
import { KeyInfoEditor } from "@/components/organizations/KeyInfoEditor";
import { HistoryExportButton } from "@/components/organizations/HistoryExportButton";
import { getCurrentUser } from "@/lib/auth";
import { getGroupMembers, getOrganization, listUsers } from "@/lib/data/organizations";
import { GroupSection } from "@/components/customer-card/GroupSection";
import { getContacts, getDocuments, getMaxFileSizeMb, getPlannedVisits, getTasks, getTimeline } from "@/lib/data/customer-card";
import { VisitPanel } from "@/components/customer-card/VisitPanel";
import { Tabs } from "@/components/ui/Tabs";
import { CustomerSalesCases } from "@/components/sales/CustomerSalesCases";
import { getCustomerSalesCases } from "@/lib/data/sales";
import { ContactsSection } from "@/components/customer-card/ContactsSection";
import { DocumentsSection } from "@/components/customer-card/DocumentsSection";
import { QuickLogButton } from "@/components/customer-card/QuickLogButton";
import { TasksSection } from "@/components/customer-card/TasksSection";
import { Timeline } from "@/components/customer-card/Timeline";
import { formatDate, formatDateTime, formatMoney, formatNumber } from "@/lib/format";
import { countryName, industryLabel, leadSourceLabel, salesSourceLabel, woodSpeciesLabel, type VisitState } from "@/i18n/da";
import { updateKeyInfo } from "../actions";

export const metadata: Metadata = { title: "Kundekort" };

type Params = Promise<{ id: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function CustomerCardPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <Suspense fallback={<><PageHeader eyebrow="Kundekort" title="…" /><LoadingBlock /></>}>
      <CustomerCard params={params} searchParams={searchParams} />
    </Suspense>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  const empty = children === null || children === undefined || children === "";
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs font-bold tracking-[0.08em] text-ink-muted uppercase">{label}</dt>
      <dd className="break-words">{empty ? <span className="text-ink-muted">–</span> : children}</dd>
    </div>
  );
}

async function CustomerCard({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const timelineLimit = Math.min(Math.max(Number(sp.tidslinje) || 50, 50), 1000);
  const [user, org, users] = await Promise.all([getCurrentUser(), getOrganization(id), listUsers()]);
  if (!org?.id) notFound();
  const [contacts, timeline, tasks, documents, maxMb, planned, salesCases] = await Promise.all([
    getContacts(org.id),
    getTimeline(org.id, timelineLimit),
    getTasks(org.id),
    getDocuments(org.id),
    getMaxFileSizeMb(),
    getPlannedVisits(org.id),
    getCustomerSalesCases(org.id),
  ]);
  const inGroup = Boolean(org.parent_organization_id) || (org.child_count ?? 0) > 0;
  const groupMembers = inGroup && org.group_root_id ? await getGroupMembers(org.group_root_id) : [];
  const contactLite = contacts.map((c) => ({ id: c.id, full_name: c.full_name, title: c.title, has_left: c.has_left, email: c.email }));
  const nameOf = (userId: string | null) => users.find((u) => u.id === userId)?.full_name ?? "";
  const address = [org.street, [org.postal_code, org.city].filter(Boolean).join(" "), org.country !== "DK" ? countryName(org.country) : ""]
    .filter(Boolean)
    .join(", ");

  return (
    <>
      <Link href="/kunder" className="mb-4 inline-flex min-h-11 items-center gap-2 font-medium text-navy hover:underline">
        <ArrowLeft size={18} aria-hidden /> Alle kunder
      </Link>

      <PageHeader
        eyebrow="Kundekort"
        title={org.name}
        actions={(
          <>
            <ButtonLink href={`/kunder/${org.id}/moede`} variant="ghost" icon={<Printer size={18} aria-hidden />}>Mødeforberedelse</ButtonLink>
            {user.isAdmin && (
              <HistoryExportButton label="Historik" params={{ kunde: org.id }}
                description={`Interaktioner, salgssager, påmindelser og ændringer for ${org.name ?? "kunden"}.`} />
            )}
            {user.canWrite && <QuickLogButton orgId={org.id} contacts={contactLite} plannedVisits={planned} />}
            {user.canWrite && (
              <>
                <a href={`/api/eksport/kunde/${org.id}`} download className={buttonClasses("ghost")} title="Eksportér alle data om kunden (GDPR)">
                  <Download size={18} aria-hidden /> Eksportér
                </a>
                <ButtonLink href={`/kunder/${org.id}/rediger`} variant="secondary" icon={<Pencil size={18} aria-hidden />}>Rediger</ButtonLink>
                <DeleteOrganizationButton id={org.id} name={org.name ?? ""} />
              </>
            )}
          </>
        )}
      >
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {org.customer_class && <ClassBadge value={org.customer_class} />}
          {org.status && <OrganizationStatusBadge value={org.status} />}
          {org.city && <span className="text-ink-muted">{org.city}</span>}
          {org.account_manager_name && <span className="text-ink-muted">· Ansvarlig: {org.account_manager_name}</span>}
          {org.main_phone && <a href={`tel:${org.main_phone}`} className="text-navy underline">{org.main_phone}</a>}
        </div>
        {org.parent_organization_id && org.parent_name && (
          <p className="mt-2 text-ink-muted">
            Del af koncern: <Link href={`/kunder/${org.parent_organization_id}`} className="font-semibold text-navy underline">{org.parent_name}</Link>
          </p>
        )}
        {!org.parent_organization_id && (org.child_count ?? 0) > 0 && (
          <p className="mt-2 text-ink-muted">Moderselskab med {org.child_count} {org.child_count === 1 ? "datterselskab" : "datterselskaber"}</p>
        )}
      </PageHeader>

      {sp.gemt === "1" && <Notice kind="success" className="mb-4">Kunden er gemt.</Notice>}

      <div className="flex flex-col gap-6">
        <KeyInfoEditor value={org.key_info} canWrite={user.canWrite} action={updateKeyInfo.bind(null, org.id)} />

        <Tabs
          label="Kundekortets afsnit"
          items={[
            {
              id: "overblik",
              label: "Overblik",
              content: (
                <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
                  <div className="flex flex-col gap-6 xl:col-span-2">
                    <Timeline
                      orgId={org.id}
                      items={timeline.items}
                      hasMore={timeline.hasMore}
                      limit={timelineLimit}
                      contacts={contactLite}
                      users={users.map((u) => ({ id: u.id, full_name: u.full_name }))}
                      canWrite={user.canWrite}
                      currentUserId={user.id}
                      isAdmin={user.isAdmin}
                      plannedVisits={planned}
                    />
                  </div>
                  <div className="flex flex-col gap-6">
                    <VisitPanel
                      orgId={org.id}
                      canWrite={user.canWrite}
                      planned={planned}
                      info={{
                        status: org.status!,
                        customerClass: org.customer_class!,
                        intervalMonths: org.visit_interval_months,
                        nextVisitOn: org.next_visit_on,
                        source: org.next_visit_source,
                        state: (org.visit_state ?? "none") as VisitState,
                        lastPhysicalVisitOn: org.last_physical_visit_on,
                        lastContactOn: org.last_contact_on,
                        lastContactType: org.last_contact_type,
                        policy: org.visit_policy ?? "follow_class",
                        exemptionReason: org.visit_exemption_reason,
                        exemptionNote: org.visit_exemption_note,
                        reviewOn: org.visit_review_on,
                        openOpportunities: org.open_opportunity_count ?? 0,
                        dueByClassOn: org.due_by_class_on,
                        plannedAfterDue: org.planned_after_due ?? false,
                      }}
                    />
                    <TasksSection orgId={org.id} tasks={tasks} contacts={contactLite} canWrite={user.canWrite} />
                  </div>
                </div>
              ),
            },
            {
              id: "kontakter",
              label: "Kontakter",
              count: contacts.filter((c) => !c.has_left).length,
              content: (
                <div className="max-w-4xl">
                  <ContactsSection orgId={org.id} contacts={contacts} canWrite={user.canWrite} isAdmin={user.isAdmin} />
                </div>
              ),
            },
            {
              id: "salg",
              label: "Salg",
              count: salesCases.filter((c) => c.stage !== "closed").length,
              content: (
                <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
                  <Card>
                    <SectionTitle>Vores salg til kunden</SectionTitle>
                    <dl className="grid grid-cols-3 gap-4">
                      <Detail label="12 mdr.">{formatMoney(org.sales_12m_amount, org.sales_currency ?? "DKK")}</Detail>
                      <Detail label="24 mdr.">{formatMoney(org.sales_24m_amount, org.sales_currency ?? "DKK")}</Detail>
                      <Detail label="36 mdr.">{formatMoney(org.sales_36m_amount, org.sales_currency ?? "DKK")}</Detail>
                      <Detail label="Købt m³, 12 mdr.">{org.sales_12m_volume_m3 !== null ? `${formatNumber(org.sales_12m_volume_m3)} m³` : ""}</Detail>
                      {org.sales_12m_volume_m3 !== null && org.annual_potential_m3 ? (
                        <Detail label="Andel af potentiale">{`${formatNumber(Math.round((Number(org.sales_12m_volume_m3) / Number(org.annual_potential_m3)) * 100))} %`}</Detail>
                      ) : null}
                    </dl>
                    {(org.sales_as_of || org.sales_source) && (
                      <p className="mt-3 text-sm text-ink-muted">
                        {org.sales_as_of && <>Opdateret pr. {formatDate(org.sales_as_of)}</>}
                        {org.sales_source && <> ({org.sales_source === "erp" ? "fra Business Central" : salesSourceLabel[org.sales_source]})</>}
                      </p>
                    )}
                  </Card>
                  <CustomerSalesCases
                    orgId={org.id}
                    currency={org.annual_potential_currency}
                    cases={salesCases}
                    contacts={contacts.filter((c) => !c.has_left).map((c) => ({ id: c.id, name: c.full_name }))}
                    users={users.filter((u) => u.is_active).map((u) => ({ id: u.id, name: u.full_name }))}
                    currentUserId={user.id}
                    canWrite={user.canWrite}
                  />
                </div>
              ),
            },
            ...(inGroup && org.group_root_id ? [{
              id: "koncern",
              label: "Koncern",
              count: groupMembers.length,
              content: <GroupSection members={groupMembers} rootId={org.group_root_id} currentId={org.id} />,
            }] : []),
            {
              id: "stamdata",
              label: "Stamdata",
              content: (
                <div className="flex flex-col gap-4">
                  <Card>
                    <SectionTitle>Stamdata</SectionTitle>
                    <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
                      <Detail label="Kundeansvarlig">{org.account_manager_name}</Detail>
                      <Detail label="CVR / reg.nr.">{org.registration_number}</Detail>
                      <Detail label="Kundenummer">{org.customer_number}</Detail>
                      <Detail label="BC-kundenummer">{org.bc_customer_no}</Detail>
                      <Detail label="Moderselskab">
                        {org.parent_organization_id && org.parent_name && (
                          <Link href={`/kunder/${org.parent_organization_id}`} className="text-navy underline">{org.parent_name}</Link>
                        )}
                      </Detail>
                      <Detail label="Adresse">{address}</Detail>
                      <Detail label="Marked / region">{org.market}</Detail>
                      <Detail label="Website">
                        {org.website && (
                          <a href={org.website} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-navy underline">
                            {org.website.replace(/^https?:\/\//, "")} <ExternalLink size={14} aria-hidden />
                            <span className="sr-only">(åbner i nyt vindue)</span>
                          </a>
                        )}
                      </Detail>
                      <Detail label="Hovedtelefon">{org.main_phone && <a href={`tel:${org.main_phone}`} className="text-navy underline">{org.main_phone}</a>}</Detail>
                      <Detail label="Generel e-mail">{org.general_email && <a href={`mailto:${org.general_email}`} className="text-navy underline">{org.general_email}</a>}</Detail>
                      <Detail label="Branche">{org.industry && industryLabel[org.industry]}</Detail>
                      <Detail label="Kundekilde">{org.lead_source && leadSourceLabel[org.lead_source]}</Detail>
                      <Detail label="Antal ansatte">{formatNumber(org.employee_count)}</Detail>
                      <Detail label="Træsorter">{(org.wood_species ?? []).map((w) => woodSpeciesLabel[w]).join(", ")}</Detail>
                      <Detail label="Årligt potentiale">{formatMoney(org.annual_potential_amount, org.annual_potential_currency ?? "DKK")}</Detail>
                      <Detail label="Potentiale i m³">{org.annual_potential_m3 !== null ? `${formatNumber(org.annual_potential_m3)} m³` : ""}</Detail>
                      <Detail label="Kundens omsætning">{formatMoney(org.customer_turnover_amount, org.customer_turnover_currency ?? "DKK")}</Detail>
                      <Detail label="Kunde siden">{formatDate(org.customer_since)}</Detail>
                      <div className="sm:col-span-2 lg:col-span-3">
                        <Detail label="Egen produktion / nuværende leverandører">
                          {org.current_suppliers && <span className="whitespace-pre-wrap">{org.current_suppliers}</span>}
                        </Detail>
                      </div>
                    </dl>
                  </Card>
                  <p className="text-sm text-ink-muted">
                    Oprettet {formatDateTime(org.created_at)} af {nameOf(org.created_by) || "system"}.
                    <br />
                    Senest ændret {formatDateTime(org.updated_at)} af {nameOf(org.updated_by) || "system"}.
                  </p>
                </div>
              ),
            },
            {
              id: "dokumenter",
              label: "Dokumenter",
              count: documents.length,
              content: (
                <div className="max-w-4xl">
                  <DocumentsSection orgId={org.id} documents={documents} canWrite={user.canWrite} maxMb={maxMb} />
                </div>
              ),
            },
          ]}
        />
      </div>
    </>
  );
}
