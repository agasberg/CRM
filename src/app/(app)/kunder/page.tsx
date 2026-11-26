import type { Metadata } from "next";
import { Plus } from "lucide-react";
import { Suspense } from "react";
import { appConfig } from "@/config/app";
import { ButtonLink } from "@/components/ui/Button";
import { EmptyState, Notice } from "@/components/ui/Notice";
import { PageHeader } from "@/components/ui/PageHeader";
import { Pagination } from "@/components/ui/Pagination";
import { ListFilters } from "@/components/organizations/ListFilters";
import { OrganizationList } from "@/components/organizations/OrganizationList";
import { LoadingBlock } from "@/components/ui/Loading";
import { getCurrentUser } from "@/lib/auth";
import { listMarkets, listOrganizations, listUsers } from "@/lib/data/organizations";
import { parseListParams, toQueryString } from "@/domain/organizations/list-params";
import { formatNumber } from "@/lib/format";

export const metadata: Metadata = { title: "Kunder" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function CustomersPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<><PageHeader eyebrow="Kunder" title="Kundeoversigt" /><LoadingBlock /></>}>
      <CustomersContent searchParams={searchParams} />
    </Suspense>
  );
}

async function CustomersContent({ searchParams }: { searchParams: SearchParams }) {
  const raw = await searchParams;
  const params = parseListParams(raw);
  const [user, { rows, total }, users, markets] = await Promise.all([
    getCurrentUser(),
    listOrganizations(params),
    listUsers(),
    listMarkets(),
  ]);
  const filtered = Boolean(params.q || params.ansvarlig || params.klasse || params.status || params.marked || params.besoeg);

  return (
    <>
      <PageHeader
        eyebrow="Kunder"
        title="Kundeoversigt"
        actions={user.canWrite && <ButtonLink href="/kunder/ny" icon={<Plus size={18} aria-hidden />}>Ny kunde</ButtonLink>}
      >
        <p className="mt-3 text-ink-muted tabular" aria-live="polite">
          {formatNumber(total)} {total === 1 ? "kunde" : "kunder"}{filtered ? " matcher" : ""}
        </p>
      </PageHeader>

      {raw.slettet === "1" && <Notice kind="success" className="mb-4">Kunden er slettet.</Notice>}

      <ListFilters params={params} users={users.filter((u) => u.is_active)} markets={markets} />

      {rows.length === 0 ? (
        filtered ? (
          <EmptyState title="Ingen kunder matcher">Prøv en anden søgning, eller nulstil filtrene.</EmptyState>
        ) : (
          <EmptyState
            title="Der er ingen kunder endnu"
            action={user.canWrite && <ButtonLink href="/kunder/ny">Opret den første kunde</ButtonLink>}
          >
            Opret en kunde, eller importér dine kunder fra Excel (kommer i fase 2).
          </EmptyState>
        )
      ) : (
        <OrganizationList rows={rows} params={params} />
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
