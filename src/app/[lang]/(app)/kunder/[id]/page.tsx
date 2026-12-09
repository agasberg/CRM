import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { ArrowLeft, Download, ExternalLink, MapPin, Pencil, Printer } from "lucide-react";
import { ButtonLink, buttonClasses } from "@/components/ui/Button";
import { ClassBadge, OrganizationStatusBadge } from "@/components/ui/Badge";
import { Card, SectionTitle } from "@/components/ui/Card";
import { LoadingBlock } from "@/components/ui/Loading";
import { Notice } from "@/components/ui/Notice";
import { PageHeader } from "@/components/ui/PageHeader";
import { DeleteOrganizationButton } from "@/components/organizations/DeleteOrganizationButton";
import { KeyInfoEditor } from "@/components/organizations/KeyInfoEditor";
import { HistoryExportButton } from "@/components/organizations/HistoryExportButton";
import { getCustomerLocation } from "@/lib/data/map";
import { listCompetitors } from "@/lib/data/competitors";
import { competitorValues, competitorWords, describeCompetitors } from "@/domain/organizations/competitors";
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
import type { VisitState } from "@/i18n/da/labels";
import { countryName } from "@/i18n/messages";
import { getFormat, getMessages } from "@/i18n/server";
import { updateKeyInfo } from "../actions";

export async function generateMetadata() {
  return { title: (await getMessages()).card.page.title };
}

type Params = Promise<{ id: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function CustomerCardPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const t = (await getMessages()).card.page;
  return (
    <Suspense fallback={<><PageHeader eyebrow={t.title} title="…" /><LoadingBlock /></>}>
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
  const [user, org, users, messages, fmt] = await Promise.all([getCurrentUser(), getOrganization(id), listUsers(), getMessages(), getFormat()]);
  const t = messages.card.page;
  const f = messages.card.fields;
  const l = messages.labels;
  const { date: formatDate, dateTime: formatDateTime, money: formatMoney, number: formatNumber } = fmt;
  if (!org?.id) notFound();
  const [contacts, timeline, tasks, documents, maxMb, planned, salesCases, location, competitorList] = await Promise.all([
    getContacts(org.id),
    getTimeline(org.id, timelineLimit),
    getTasks(org.id),
    getDocuments(org.id),
    getMaxFileSizeMb(),
    getPlannedVisits(org.id),
    getCustomerSalesCases(org.id),
    getCustomerLocation(org.id),
    listCompetitors(),
  ]);
  const inGroup = Boolean(org.parent_organization_id) || (org.child_count ?? 0) > 0;
  const groupMembers = inGroup && org.group_root_id ? await getGroupMembers(org.group_root_id) : [];
  const contactLite = contacts.map((c) => ({ id: c.id, full_name: c.full_name, title: c.title, has_left: c.has_left, email: c.email }));
  const nameOf = (userId: string | null) => users.find((u) => u.id === userId)?.full_name ?? "";
  const address = [org.street, [org.postal_code, org.city].filter(Boolean).join(" "), org.country !== "DK" ? countryName(messages, org.country) : ""]
    .filter(Boolean)
    .join(", ");

  return (
    <>
      <Link href="/kunder" className="mb-4 inline-flex min-h-11 items-center gap-2 font-medium text-navy hover:underline">
        <ArrowLeft size={18} aria-hidden /> {t.allCustomers}
      </Link>

      <PageHeader
        eyebrow={t.title}
        title={org.name}
        actions={(
          <>
            <ButtonLink href={`/kunder/${org.id}/moede`} variant="ghost" icon={<Printer size={18} aria-hidden />}>{t.meetingPrep}</ButtonLink>
            {user.isAdmin && (
              <HistoryExportButton label={messages.customers.history.cardButton} params={{ kunde: org.id }}
                description={messages.customers.history.cardText} />
            )}
            {user.canWrite && <QuickLogButton orgId={org.id} contacts={contactLite} plannedVisits={planned} />}
            {user.canWrite && (
              <>
                <a href={`/api/eksport/kunde/${org.id}`} download className={buttonClasses("ghost")} title={t.gdprExportTitle}>
                  <Download size={18} aria-hidden /> {t.gdprExport}
                </a>
                <ButtonLink href={`/kunder/${org.id}/rediger`} variant="secondary" icon={<Pencil size={18} aria-hidden />}>{messages.common.edit}</ButtonLink>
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
          {location?.location_state === "found" && (
            <Link href={`/kort?kunde=${org.id}`} className="inline-flex items-center gap-1 font-medium text-navy underline"
              title={location.location_precision === "area" ? messages.map.cardApproximate : undefined}>
              <MapPin size={16} aria-hidden /> {messages.map.showOnMap}
            </Link>
          )}
          {location?.location_state === "not_found" && <span className="text-sm text-ink-muted">{messages.map.cardNotFound}</span>}
          {org.account_manager_name && <span className="text-ink-muted">{t.manager(org.account_manager_name)}</span>}
          {org.main_phone && <a href={`tel:${org.main_phone}`} className="text-navy underline">{org.main_phone}</a>}
        </div>
        {org.parent_organization_id && org.parent_name && (
          <p className="mt-2 text-ink-muted">
            {t.partOfGroup} <Link href={`/kunder/${org.parent_organization_id}`} className="font-semibold text-navy underline">{org.parent_name}</Link>
          </p>
        )}
        {!org.parent_organization_id && (org.child_count ?? 0) > 0 && (
          <p className="mt-2 text-ink-muted">{t.parentOf(org.child_count ?? 0)}</p>
        )}
      </PageHeader>

      {sp.gemt === "1" && <Notice kind="success" className="mb-4">{t.saved}</Notice>}

      <div className="flex flex-col gap-6">
        <KeyInfoEditor value={org.key_info} canWrite={user.canWrite} action={updateKeyInfo.bind(null, org.id)} />

        <Tabs
          label={t.sections}
          items={[
            {
              id: "overblik",
              label: t.tabs.overview,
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
              label: t.tabs.contacts,
              count: contacts.filter((c) => !c.has_left).length,
              content: (
                <div className="max-w-4xl">
                  <ContactsSection orgId={org.id} contacts={contacts} canWrite={user.canWrite} isAdmin={user.isAdmin} />
                </div>
              ),
            },
            {
              id: "salg",
              label: t.tabs.sales,
              count: salesCases.filter((c) => c.stage !== "closed").length,
              content: (
                <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
                  <Card>
                    <SectionTitle>{t.ourSales}</SectionTitle>
                    <dl className="grid grid-cols-3 gap-4">
                      <Detail label={t.m12}>{formatMoney(org.sales_12m_amount, org.sales_currency ?? "DKK")}</Detail>
                      <Detail label={t.m24}>{formatMoney(org.sales_24m_amount, org.sales_currency ?? "DKK")}</Detail>
                      <Detail label={t.m36}>{formatMoney(org.sales_36m_amount, org.sales_currency ?? "DKK")}</Detail>
                      <Detail label={t.boughtM3}>{org.sales_12m_volume_m3 !== null ? `${formatNumber(org.sales_12m_volume_m3)} m³` : ""}</Detail>
                      {org.sales_12m_volume_m3 !== null && org.annual_potential_m3 ? (
                        <Detail label={t.shareOfPotential}>{`${formatNumber(Math.round((Number(org.sales_12m_volume_m3) / Number(org.annual_potential_m3)) * 100))} %`}</Detail>
                      ) : null}
                    </dl>
                    {(org.sales_as_of || org.sales_source) && (
                      <p className="mt-3 text-sm text-ink-muted">
                        {org.sales_as_of && t.updatedAsOf(formatDate(org.sales_as_of))}
                        {org.sales_source && <> ({org.sales_source === "erp" ? t.fromBc : l.salesSource[org.sales_source]})</>}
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
              label: t.tabs.group,
              count: groupMembers.length,
              content: <GroupSection members={groupMembers} rootId={org.group_root_id} currentId={org.id} />,
            }] : []),
            {
              id: "stamdata",
              label: t.tabs.masterData,
              content: (
                <div className="flex flex-col gap-4">
                  <Card>
                    <SectionTitle>{t.tabs.masterData}</SectionTitle>
                    <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
                      <Detail label={f.manager}>{org.account_manager_name}</Detail>
                      <Detail label={f.registration}>{org.registration_number}</Detail>
                      <Detail label={f.customerNumberShort}>{org.customer_number}</Detail>
                      <Detail label={f.bcNo}>{org.bc_customer_no}</Detail>
                      <Detail label={f.parent}>
                        {org.parent_organization_id && org.parent_name && (
                          <Link href={`/kunder/${org.parent_organization_id}`} className="text-navy underline">{org.parent_name}</Link>
                        )}
                      </Detail>
                      <Detail label={f.address}>{address}</Detail>
                      <Detail label={f.market}>{org.market}</Detail>
                      <Detail label={f.website}>
                        {org.website && (
                          <a href={org.website} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-navy underline">
                            {org.website.replace(/^https?:\/\//, "")} <ExternalLink size={14} aria-hidden />
                            <span className="sr-only">{t.opensNewWindow}</span>
                          </a>
                        )}
                      </Detail>
                      <Detail label={f.mainPhone}>{org.main_phone && <a href={`tel:${org.main_phone}`} className="text-navy underline">{org.main_phone}</a>}</Detail>
                      <Detail label={f.generalEmail}>{org.general_email && <a href={`mailto:${org.general_email}`} className="text-navy underline">{org.general_email}</a>}</Detail>
                      <Detail label={f.industry}>{org.industry && l.industry[org.industry]}</Detail>
                      <Detail label={f.leadSource}>{org.lead_source && l.leadSource[org.lead_source]}</Detail>
                      <Detail label={f.employees}>{formatNumber(org.employee_count)}</Detail>
                      <Detail label={f.woodSpecies}>{(org.wood_species ?? []).map((w) => l.woodSpecies[w]).join(", ")}</Detail>
                      <Detail label={f.annualPotential}>{formatMoney(org.annual_potential_amount, org.annual_potential_currency ?? "DKK")}</Detail>
                      <Detail label={f.potentialM3}>{org.annual_potential_m3 !== null ? `${formatNumber(org.annual_potential_m3)} m³` : ""}</Detail>
                      <Detail label={f.turnover}>{formatMoney(org.customer_turnover_amount, org.customer_turnover_currency ?? "DKK")}</Detail>
                      <Detail label={f.customerSince}>{formatDate(org.customer_since)}</Detail>
                      <div className="sm:col-span-2 lg:col-span-3">
                        <Detail label={messages.competitors.cardLabel}>
                          <span className={org.competitor_status === null ? "text-ink-muted" : undefined} data-testid="card-competitors">
                            {describeCompetitors(competitorValues(org), competitorList, competitorWords(messages))}
                          </span>
                        </Detail>
                      </div>
                      <div className="sm:col-span-2 lg:col-span-3">
                        <Detail label={f.suppliers}>
                          {org.current_suppliers && <span className="whitespace-pre-wrap">{org.current_suppliers}</span>}
                        </Detail>
                      </div>
                    </dl>
                  </Card>
                  <p className="text-sm text-ink-muted">
                    {t.created(formatDateTime(org.created_at), nameOf(org.created_by) || t.systemLower)}
                    <br />
                    {t.changed(formatDateTime(org.updated_at), nameOf(org.updated_by) || t.systemLower)}
                  </p>
                </div>
              ),
            },
            {
              id: "dokumenter",
              label: t.tabs.documents,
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
