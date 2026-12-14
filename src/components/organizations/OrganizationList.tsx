import Link from "next/link";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { ClassBadge, OrganizationStatusBadge, VisitStateBadge } from "@/components/ui/Badge";
import { Table, Td, Th, Tr } from "@/components/ui/Table";
import type { Formatters } from "@/lib/format";
import type { Messages } from "@/i18n/messages";
import { getFormat, getMessages } from "@/i18n/server";
import type { OptionalColumn } from "@/domain/organizations/list-columns";
import { toQueryString, type ListParams, type SortKey } from "@/domain/organizations/list-params";
import type { OrganizationListRow } from "@/lib/data/organizations";
import { bulkFormId } from "./bulk-form-id";
import type { VisitState } from "@/i18n/da/labels";

function SortHeader({ label, sortKey, params, className, hint }: { label: string; sortKey: SortKey; params: ListParams; className?: string; hint: string }) {
  const active = params.sort === sortKey;
  const nextDir = active && params.retning === "asc" ? "desc" : "asc";
  const href = `/kunder${toQueryString({ ...params, sort: sortKey, retning: nextDir, side: 1 })}`;
  const Icon = !active ? ArrowUpDown : params.retning === "asc" ? ArrowUp : ArrowDown;
  return (
    <Th aria-sort={active ? (params.retning === "asc" ? "ascending" : "descending") : "none"} className={className}>
      <Link href={href} className="inline-flex items-center gap-1 hover:text-navy">
        {label}
        <Icon size={14} aria-hidden />
        <span className="sr-only">{hint}</span>
      </Link>
    </Th>
  );
}

function NextVisit({ row, f }: { row: OrganizationListRow; f: Formatters }) {
  return (
    <div className="flex flex-col items-start gap-1">
      {row.next_visit_on && <span className="tabular">{f.date(row.next_visit_on)}</span>}
      {row.visit_state && row.visit_state !== "none" && (
        <VisitStateBadge state={row.visit_state as VisitState} planned={row.next_visit_source === "planned"} plannedLate={row.planned_after_due ?? false} />
      )}
      {row.visit_state === "none" && row.next_visit_source === "planned" && <VisitStateBadge state="ok" planned />}
    </div>
  );
}

/** Optional sales columns: which database field each one shows. */
const salesField = {
  salg12: "sales_12m_amount",
  salg24: "sales_24m_amount",
  salg36: "sales_36m_amount",
  m3_12: "sales_12m_volume_m3",
} as const satisfies Record<OptionalColumn, keyof OrganizationListRow>;

function salesValueOf(f: Formatters, row: OrganizationListRow, column: OptionalColumn) {
  const value = row[salesField[column]];
  if (column === "m3_12") return value === null ? "" : `${f.number(value)} m³`;
  return f.money(value, row.sales_currency ?? "DKK");
}

export async function OrganizationList({
  rows,
  params,
  columns = [],
  selectable = false,
}: {
  rows: OrganizationListRow[];
  params: ListParams;
  columns?: OptionalColumn[];
  /** Show checkboxes for "Ret flere på én gang". */
  selectable?: boolean;
}) {
  const [messages, f] = await Promise.all([getMessages(), getFormat()]);
  const m = messages.customers.table;
  const cols = messages.customers.columns;
  const hint = m.sortHint;
  const salesValue = (row: OrganizationListRow, c: OptionalColumn) => salesValueOf(f, row, c);
  const pick = (row: OrganizationListRow) =>
    selectable ? (
      <input type="checkbox" name="ids" value={row.id ?? ""} form={bulkFormId} aria-label={m.selectRow(row.name)} className="h-5 w-5 accent-navy" />
    ) : null;
  return (
    <>
      {/* Desktop and tablet: table */}
      <Table caption={m.caption} className="hidden md:block">
        <thead>
          <tr>
            {selectable && <Th className="w-10"><span className="sr-only">{m.select}</span></Th>}
            <SortHeader hint={hint} label={m.customer} sortKey="navn" params={params} />
            <SortHeader hint={hint} label={m.customerClass} sortKey="klasse" params={params} />
            <SortHeader hint={hint} label={m.status} sortKey="status" params={params} />
            <SortHeader hint={hint} label={m.manager} sortKey="ansvarlig" params={params} className="hidden xl:table-cell" />
            <SortHeader hint={hint} label={m.market} sortKey="marked" params={params} className="hidden lg:table-cell" />
            <SortHeader hint={hint} label={m.industry} sortKey="branche" params={params} />
            <SortHeader hint={hint} label={m.lastVisit} sortKey="seneste" params={params} />
            <SortHeader hint={hint} label={m.nextVisit} sortKey="besoeg" params={params} />
            {columns.map((c) => (
              <SortHeader hint={hint} key={c} label={cols[c].label} sortKey={c} params={params} className="text-right" />
            ))}
            <Th className="text-right">{m.opportunities}</Th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <Tr key={row.id}>
              {selectable && <Td>{pick(row)}</Td>}
              <Td className="min-w-56">
                <Link href={`/kunder/${row.id}`} className="font-semibold text-navy hover:underline">
                  {row.name}
                </Link>
                {row.city && <div className="text-sm text-ink-muted">{row.city}</div>}
                <GroupNote row={row} m={m} />
                {row.found_in_timeline && <div className="text-sm text-ink-muted italic">{m.foundInTimeline}</div>}
              </Td>
              <Td>{row.customer_class && <ClassBadge value={row.customer_class} />}</Td>
              <Td>{row.status && <OrganizationStatusBadge value={row.status} />}</Td>
              <Td className="hidden xl:table-cell">{row.account_manager_name}</Td>
              <Td className="hidden lg:table-cell">{row.market}</Td>
              <Td>{row.industry ? messages.labels.industry[row.industry] : <span className="text-ink-muted">–</span>}</Td>
              <Td className="tabular">{f.date(row.last_physical_visit_on) || <span className="text-ink-muted">–</span>}</Td>
              <Td><NextVisit row={row} f={f} /></Td>
              {columns.map((c) => (
                <Td key={c} className="text-right whitespace-nowrap tabular">
                  {salesValue(row, c) || <span className="text-ink-muted">–</span>}
                </Td>
              ))}
              <Td className="text-right tabular">{row.open_opportunity_count || ""}</Td>
            </Tr>
          ))}
        </tbody>
      </Table>

      {/* Phone: one card per customer, large tap area */}
      <ul className="flex flex-col gap-2 md:hidden">
        {rows.map((row) => (
          <li key={row.id} className={selectable ? "flex items-center gap-3" : undefined}>
            {pick(row)}
            <Link href={`/kunder/${row.id}`} className="block flex-1 rounded-card border border-line bg-white p-4 active:bg-row-hover">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-navy">{row.name}</p>
                  {(row.city || row.industry) && (
                    <p className="text-sm text-ink-muted">{[row.city, row.industry && messages.labels.industry[row.industry]].filter(Boolean).join(" · ")}</p>
                  )}
                  <GroupNote row={row} m={m} />
                  {row.found_in_timeline && <p className="text-sm text-ink-muted italic">{m.foundInTimeline}</p>}
                </div>
                {row.customer_class && <ClassBadge value={row.customer_class} />}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                {row.status && <OrganizationStatusBadge value={row.status} />}
                <NextVisit row={row} f={f} />
              </div>
              {columns.some((c) => salesValue(row, c)) && (
                <dl className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                  {columns.map((c) => salesValue(row, c) && (
                    <div key={c} className="flex gap-1">
                      <dt className="text-ink-muted">{cols[c].label}</dt>
                      <dd className="tabular">{salesValue(row, c)}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

/** "Koncern: Holding A/S" under a subsidiary, "Moderselskab · 3 datterselskaber" under a top company. */
function GroupNote({ row, m }: { row: OrganizationListRow; m: Messages["customers"]["table"] }) {
  if (row.parent_organization_id && row.parent_name) {
    return <div className="text-sm text-ink-muted">{m.group(row.parent_name)}</div>;
  }
  const n = row.child_count ?? 0;
  if (n > 0) return <div className="text-sm text-ink-muted">{m.parent(n)}</div>;
  return null;
}
