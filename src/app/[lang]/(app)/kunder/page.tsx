import { CheckSquare, FileSpreadsheet, MapPin, Plus } from "lucide-react";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { appConfig } from "@/config/app";
import { ButtonLink, buttonClasses } from "@/components/ui/Button";
import { EmptyState, Notice } from "@/components/ui/Notice";
import { PageHeader } from "@/components/ui/PageHeader";
import { Pagination } from "@/components/ui/Pagination";
import { ColumnPicker } from "@/components/organizations/ColumnPicker";
import { HistoryExportButton } from "@/components/organizations/HistoryExportButton";
import { ListFilters } from "@/components/organizations/ListFilters";
import { BulkEditBar } from "@/components/organizations/BulkEditBar";
import { SavedViews } from "@/components/organizations/SavedViews";
import { OrganizationList } from "@/components/organizations/OrganizationList";
import { LoadingBlock } from "@/components/ui/Loading";
import { getCurrentUser } from "@/lib/auth";
import { listCompetitors } from "@/lib/data/competitors";
import { listGroups, listMarkets, listOrganizations, listSavedViews, listUsers } from "@/lib/data/organizations";
import { parseListParams, toQueryString } from "@/domain/organizations/list-params";
import { getFormat, getMessages } from "@/i18n/server";
import { listColumnsCookie, parseColumns } from "@/domain/organizations/list-columns";

export async function generateMetadata() {
  return { title: (await getMessages()).customers.title };
}

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function CustomersPage({ searchParams }: { searchParams: SearchParams }) {
  const m = (await getMessages()).customers;
  return (
    <Suspense fallback={<><PageHeader eyebrow={m.title} title={m.overview} /><LoadingBlock /></>}>
      <CustomersContent searchParams={searchParams} />
    </Suspense>
  );
}

async function CustomersContent({ searchParams }: { searchParams: SearchParams }) {
  const raw = await searchParams;
  const params = parseListParams(raw);
  const [user, { rows, total }, users, markets, groups, competitors, views, cookieStore, messages, f] = await Promise.all([
    getCurrentUser(),
    listOrganizations(params),
    listUsers(),
    listMarkets(),
    listGroups(),
    listCompetitors(),
    listSavedViews(),
    cookies(),
    getMessages(),
    getFormat(),
  ]);
  const m = messages.customers;
  const columns = parseColumns(cookieStore.get(listColumnsCookie)?.value);
  const currentQuery = toQueryString({ ...params, side: 1, vaelg: false }).replace(/^\?/, "");
  const selecting = params.vaelg && user.canWrite;
  const filtered = Boolean(params.q || params.ansvarlig || params.klasse || params.status || params.marked || params.branche || params.besoeg || params.koncern || params.konkurrent);

  return (
    <>
      <PageHeader
        eyebrow={m.title}
        title={m.overview}
        actions={user.canWrite && <ButtonLink href="/kunder/ny" icon={<Plus size={18} aria-hidden />}>{m.newCustomer}</ButtonLink>}
      >
        <p className="mt-3 text-ink-muted tabular" aria-live="polite">
          {m.count(f.number(total), total === 1, filtered)}
        </p>
      </PageHeader>

      {raw.slettet === "1" && <Notice kind="success" className="mb-4">{m.deleted}</Notice>}

      <ListFilters params={params} users={users.filter((u) => u.is_active)} markets={markets} groups={groups} meId={user.id} competitors={competitors} />
      <SavedViews views={views.map((v) => ({ ...v, mine: v.owner_id === user.id }))} currentQuery={currentQuery} canSave={Boolean(currentQuery)} />
      {selecting && (
        <BulkEditBar
          users={users.filter((u) => u.is_active)}
          markets={markets}
          total={total}
          query={currentQuery}
          competitors={competitors}
        />
      )}

      {rows.length === 0 ? (
        filtered ? (
          <EmptyState title={m.noMatchTitle}>{m.noMatchText}</EmptyState>
        ) : (
          <EmptyState
            title={m.emptyTitle}
            action={user.canWrite && <ButtonLink href="/kunder/ny">{m.emptyAction}</ButtonLink>}
          >
            {m.emptyText}
          </EmptyState>
        )
      ) : (
        <>
          <div className="mb-2 flex flex-wrap gap-2 md:justify-end">
            <ButtonLink href={`/kort${toQueryString({ ...params, side: 1, vaelg: false, sort: "navn", retning: "asc" })}`} variant="ghost" icon={<MapPin size={18} aria-hidden />}>
              {messages.map.showOnMap}
            </ButtonLink>
            <a href={`/api/eksport/kunder${toQueryString({ ...params, side: 1, vaelg: false })}`} download className={buttonClasses("ghost")}>
              <FileSpreadsheet size={18} aria-hidden /> {m.exportExcel}
            </a>
            {user.isAdmin && (
              <HistoryExportButton
                label={m.exportHistory}
                params={Object.fromEntries(new URLSearchParams(toQueryString({ ...params, side: 1, vaelg: false })))}
                description={m.exportHistoryText(f.number(total), total === 1)}
              />
            )}
            {user.canWrite && (
              <a href={`/kunder${toQueryString({ ...params, vaelg: !params.vaelg })}`} className={buttonClasses(selecting ? "primary" : "ghost")}>
                <CheckSquare size={18} aria-hidden /> {selecting ? m.bulkClose : m.bulkOpen}
              </a>
            )}
            <ColumnPicker selected={columns} />
          </div>
          <OrganizationList rows={rows} params={params} columns={columns} selectable={selecting} />
        </>
      )}

      <Pagination
        page={params.side}
        pageSize={appConfig.pageSize}
        total={total}
        hrefFor={(side) => `/kunder${toQueryString({ ...params, side })}`}
      />
    </>
  );
}
