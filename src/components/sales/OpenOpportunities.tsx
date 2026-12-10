import Link from "next/link";
import { ShowMore } from "@/components/dashboard/ShowMore";
import { getMessages } from "@/i18n/server";
import type { SalesCaseRow } from "@/lib/data/sales";
import { SaleSummary } from "./Pipeline";

/** Front page list: open opportunities, nearest close date first (the query sorts them). */
export async function OpenOpportunities({ rows, today }: { rows: SalesCaseRow[]; today: string }) {
  const m = await getMessages();
  const t = m.sales.front;
  const late = rows.filter((r) => r.expected_close_date && r.expected_close_date < today).length;
  return (
    <>
      <p className="-mt-2 mb-2 text-sm text-ink-muted">
        {t.total(rows.length)}
        {late > 0 && <span className="font-semibold text-overdue">{t.late(late)}</span>}
        {t.order}
      </p>
      {rows.length === 0 ? (
        <p className="text-ink-muted">{t.none}</p>
      ) : (
        <ShowMore>
          {rows.map((s) => (
            <li key={s.id} className="border-b border-line py-3 last:border-b-0"><SaleSummary s={s} today={today} /></li>
          ))}
        </ShowMore>
      )}
      <p>
        <Link href="/pipeline" className="mt-2 inline-flex min-h-11 items-center font-semibold text-navy underline">{t.seeAll}</Link>
      </p>
    </>
  );
}
