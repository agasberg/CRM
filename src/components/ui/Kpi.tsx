import type { ReactNode } from "react";

/** Row of KPI tiles separated by thin dashed lines. */
export function KpiRow({ children }: { children: ReactNode }) {
  return (
    <dl className="grid grid-cols-1 rounded-card border border-line bg-white sm:grid-cols-2 lg:grid-cols-4 [&>div]:border-dashed [&>div]:border-line [&>div:not(:last-child)]:border-b sm:[&>div:not(:last-child)]:border-b-0 sm:[&>div:not(:last-child)]:border-r">
      {children}
    </dl>
  );
}

export function KpiTile({ label, value, note }: { label: string; value: ReactNode; note?: ReactNode }) {
  return (
    <div className="flex flex-col gap-1 p-5">
      <dt className="text-xs font-bold tracking-[0.12em] text-ink-muted uppercase">{label}</dt>
      <dd className="tabular text-3xl font-bold text-navy">{value}</dd>
      {note && <dd className="text-sm text-ink-muted">{note}</dd>}
    </div>
  );
}
