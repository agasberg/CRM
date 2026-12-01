import type { ReactNode } from "react";

/**
 * Row of KPI tiles separated by thin dashed lines.
 * Two columns on phones, 4 or 5 on wide screens. Every tile draws its own
 * right/bottom line; the outer edge lines are hidden by the rounded frame.
 */
export function KpiRow({ children, columns = 4 }: { children: ReactNode; columns?: 4 | 5 }) {
  return (
    <div className="overflow-hidden rounded-card border border-line bg-white">
      <dl
        className={`-mr-px -mb-px grid grid-cols-2 ${columns === 5 ? "lg:grid-cols-3 xl:grid-cols-5" : "lg:grid-cols-4"} [&>div]:border-r [&>div]:border-b [&>div]:border-dashed [&>div]:border-line`}
      >
        {children}
      </dl>
    </div>
  );
}

export function KpiTile({ label, value, note }: { label: string; value: ReactNode; note?: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 p-4 sm:p-5">
      <dt className="text-xs font-bold tracking-[0.12em] text-ink-muted uppercase">{label}</dt>
      <dd className="tabular text-2xl font-bold break-words text-navy sm:text-3xl">{value}</dd>
      {note && <dd className="text-sm text-ink-muted">{note}</dd>}
    </div>
  );
}
