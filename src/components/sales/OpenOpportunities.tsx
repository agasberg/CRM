import Link from "next/link";
import { formatMoney } from "@/lib/format";
import type { SalesCaseRow } from "@/lib/data/sales";
import { SaleSummary } from "./Pipeline";

/** Front page list: open opportunities, overdue close dates first. */
export function OpenOpportunities({ rows, today }: { rows: SalesCaseRow[]; today: string }) {
  const total = rows.reduce((s, r) => s + (r.amount ?? 0), 0);
  const late = rows.filter((r) => r.expected_close_date && r.expected_close_date < today);
  const ordered = [...late, ...rows.filter((r) => !late.includes(r))];
  return (
    <>
      <p className="tabular text-3xl font-bold text-navy">{formatMoney(total) || "0 kr."}</p>
      <p className="mb-2 text-sm text-ink-muted">
        {rows.length} salgsmuligheder{late.length > 0 && <span className="font-semibold text-overdue"> · {late.length} med overskredet lukkedato</span>}
      </p>
      {rows.length === 0 ? (
        <p className="text-ink-muted">Ingen åbne salgsmuligheder.</p>
      ) : (
        <ul>
          {ordered.slice(0, 10).map((s) => (
            <li key={s.id} className="border-b border-line py-3 last:border-b-0"><SaleSummary s={s} today={today} /></li>
          ))}
        </ul>
      )}
      <Link href="/pipeline" className="mt-2 inline-flex min-h-11 items-center font-semibold text-navy underline">
        Se hele pipelinen{rows.length > 10 ? ` (${rows.length})` : ""}
      </Link>
    </>
  );
}
