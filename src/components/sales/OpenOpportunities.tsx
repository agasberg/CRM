import Link from "next/link";
import { getFormat, getMessages } from "@/i18n/server";
import type { SalesCaseRow } from "@/lib/data/sales";
import { SaleSummary } from "./Pipeline";

/** Front page list: open opportunities, overdue close dates first. */
export async function OpenOpportunities({ rows, today }: { rows: SalesCaseRow[]; today: string }) {
  const [m, f] = await Promise.all([getMessages(), getFormat()]);
  const t = m.sales.front;
  const late = rows.filter((r) => r.expected_close_date && r.expected_close_date < today);
  const ordered = [...late, ...rows.filter((r) => !late.includes(r))];
  return (
    <>
      <p className="tabular text-3xl font-bold text-navy">{f.moneyTotals(rows)}</p>
      <p className="mb-2 text-sm text-ink-muted">
        {t.opportunities(rows.length)}{late.length > 0 && <span className="font-semibold text-overdue">{t.late(late.length)}</span>}
      </p>
      {rows.length === 0 ? (
        <p className="text-ink-muted">{t.none}</p>
      ) : (
        <ul>
          {ordered.slice(0, 10).map((s) => (
            <li key={s.id} className="border-b border-line py-3 last:border-b-0"><SaleSummary s={s} today={today} /></li>
          ))}
        </ul>
      )}
      <Link href="/pipeline" className="mt-2 inline-flex min-h-11 items-center font-semibold text-navy underline">
        {t.seeAll(rows.length > 10 ? ` (${rows.length})` : "")}
      </Link>
    </>
  );
}
