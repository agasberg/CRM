import { List } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Notice } from "@/components/ui/Notice";
import { PageHeader } from "@/components/ui/PageHeader";
import { LoadingBlock } from "@/components/ui/Loading";
import { ListFilters } from "@/components/organizations/ListFilters";
import { CustomerMap, type MapPoint } from "@/components/map/CustomerMap";
import { LocateButton } from "@/components/map/LocateButton";
import { TourPanel } from "@/components/map/TourPanel";
import { getCurrentUser } from "@/lib/auth";
import { listCompetitors } from "@/lib/data/competitors";
import { listMapCustomers, type MapRow } from "@/lib/data/map";
import { listGroups, listMarkets, listUsers } from "@/lib/data/organizations";
import { geocodingEnabled } from "@/lib/geo/locate";
import { addressLine, directionsUrl } from "@/domain/geo/geocode";
import { parseListParams, toQueryString } from "@/domain/organizations/list-params";
import { getFormat, getMessages } from "@/i18n/server";
import type { VisitState } from "@/i18n/da/labels";
import { locateNow } from "./actions";

export async function generateMetadata() {
  return { title: (await getMessages()).map.title };
}

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function MapPage({ searchParams }: { searchParams: SearchParams }) {
  const m = (await getMessages()).map;
  return (
    <Suspense fallback={<><PageHeader eyebrow={m.eyebrow} title={m.title} /><LoadingBlock /></>}>
      <MapContent searchParams={searchParams} />
    </Suspense>
  );
}

/** How many customers without a location are listed by name under the map. */
const MISSING_SHOWN = 30;

/** Legend order and the visit states each colour covers. */
const legend: { tone: "overdue" | "soon" | "ok" | "neutral"; states: VisitState[]; hollow?: boolean }[] = [
  { tone: "overdue", states: ["overdue"] },
  { tone: "overdue", states: ["never_visited"], hollow: true },
  { tone: "soon", states: ["due_soon"] },
  { tone: "ok", states: ["ok"] },
  { tone: "neutral", states: ["exempt", "none"] },
];

async function MapContent({ searchParams }: { searchParams: SearchParams }) {
  const raw = await searchParams;
  const params = parseListParams(raw);
  const focusId = typeof raw.kunde === "string" && /^[0-9a-f-]{36}$/i.test(raw.kunde) ? raw.kunde : undefined;
  const [user, rows, users, markets, groups, competitors, messages, f] = await Promise.all([
    getCurrentUser(),
    listMapCustomers(params),
    listUsers(),
    listMarkets(),
    listGroups(),
    listCompetitors(),
    getMessages(),
    getFormat(),
  ]);
  const m = messages.map;
  const query = toQueryString({ ...params, side: 1, vaelg: false });

  const onMap = rows.filter((r): r is MapRow & { id: string; latitude: number; longitude: number } =>
    r.location_state === "found" && r.id !== null && r.latitude !== null && r.longitude !== null);
  // Addresses that could not be found first: those are the ones to correct.
  const missingOrder: Record<string, number> = { not_found: 0, pending: 1, no_address: 2 };
  const missing = rows
    .filter((r) => r.location_state !== "found")
    .sort((a, b) => (missingOrder[a.location_state ?? ""] ?? 3) - (missingOrder[b.location_state ?? ""] ?? 3));
  const pendingCount = missing.filter((r) => r.location_state === "pending").length;

  const points: MapPoint[] = onMap.map((r) => {
    const visitState = (r.visit_state ?? "none") as VisitState;
    return {
      id: r.id,
      name: r.name ?? "",
      details: [r.city, r.customer_class && messages.reports.classLabel(r.customer_class), r.account_manager_name]
        .filter(Boolean)
        .join(" · "),
      latitude: r.latitude,
      longitude: r.longitude,
      approximate: r.location_precision === "area",
      visitState,
      nextVisit: r.next_visit_on ? f.date(r.next_visit_on) : null,
      directionsUrl: directionsUrl(r, { latitude: r.latitude, longitude: r.longitude }),
      address: addressLine(r),
    };
  });

  const counts = new Map<VisitState, number>();
  for (const p of points) counts.set(p.visitState, (counts.get(p.visitState) ?? 0) + 1);

  return (
    <>
      <PageHeader
        eyebrow={m.eyebrow}
        title={m.title}
        actions={
          <ButtonLink href={`/kunder${query}`} variant="secondary" icon={<List size={18} aria-hidden />}>
            {m.showList}
          </ButtonLink>
        }
      >
        <p className="mt-3 text-ink-muted tabular" aria-live="polite">
          {m.onMap(f.number(points.length), points.length === 1)}
        </p>
      </PageHeader>

      <ListFilters params={params} users={users.filter((u) => u.is_active)} markets={markets} groups={groups} meId={user.id} competitors={competitors} basePath="/kort" />

      {points.length === 0 && <Notice className="mb-4">{m.noneOnMap}</Notice>}

      <CustomerMap points={points} focusId={focusId} />

      <section aria-label={m.legendTitle} className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
        <span className="font-semibold text-navy">{m.legendTitle}</span>
        {legend.map(({ tone, states, hollow }) => (
          <span key={states.join()} className="inline-flex items-center gap-2">
            <span
              aria-hidden
              className="inline-block size-3.5 rounded-full border-2"
              style={{
                borderColor: hollow ? `var(--color-status-${tone})` : "white",
                background: hollow ? "white" : `var(--color-status-${tone})`,
                boxShadow: hollow ? undefined : `0 0 0 1px var(--color-status-${tone})`,
              }}
            />
            {states.map((s) => messages.labels.visitState[s]).join(" / ")}
            <span className="text-ink-muted tabular">({f.number(states.reduce((n, s) => n + (counts.get(s) ?? 0), 0))})</span>
          </span>
        ))}
        <span className="inline-flex items-center gap-2 text-ink-muted">
          <span aria-hidden className="inline-block size-3.5 rounded-full border-2 border-dashed border-ink-muted" />
          {m.approximateShort}
        </span>
      </section>

      <TourPanel canWrite={user.canWrite} shownIds={points.map((p) => p.id)} />

      {missing.length > 0 && (
        <Card className="mt-6">
          <h2 className="text-lg font-semibold text-navy">{m.missingTitle(f.number(missing.length), missing.length === 1)}</h2>
          <p className="mt-1 text-sm text-ink-muted">{m.missingHint}</p>
          {pendingCount > 0 && (
            <div className="mt-4 flex flex-col gap-3">
              <p className="text-sm">{m.pendingNote(f.number(pendingCount), pendingCount === 1)}</p>
              {user.canWrite && geocodingEnabled() && <LocateButton action={locateNow} />}
            </div>
          )}
          <ul className="mt-4 grid gap-x-6 gap-y-1 sm:grid-cols-2">
            {missing.slice(0, MISSING_SHOWN).map((r) => (
              <li key={r.id} className="flex flex-wrap items-baseline gap-x-2">
                <Link href={`/kunder/${r.id}`} className="font-medium text-navy underline">
                  {r.name}
                </Link>
                <span className="text-sm text-ink-muted">
                  {m.state[r.location_state as keyof typeof m.state] ?? ""}
                </span>
              </li>
            ))}
          </ul>
          {missing.length > MISSING_SHOWN && (
            <p className="mt-2 text-sm text-ink-muted">{m.missingMore(f.number(missing.length - MISSING_SHOWN))}</p>
          )}
        </Card>
      )}
    </>
  );
}
