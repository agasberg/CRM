"use client";
import { CalendarPlus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ClassBadge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { addDaysIso } from "@/lib/format";
import { useFormat, useMessages } from "@/i18n/client";
import { daysBetween, overdueSince } from "@/domain/visits/suggestions";
import { planVisit } from "@/app/[lang]/(app)/kunder/[id]/actions";
import type { Database } from "@/lib/supabase/database.types";

type Row = {
  id: string | null;
  name: string | null;
  city: string | null;
  customer_class: Database["public"]["Enums"]["customer_class"] | null;
  visit_state: string | null;
  next_visit_on: string | null;
  due_by_class_on?: string | null;
  planned_after_due?: boolean | null;
  visit_interval_months: number | null;
  last_contact_on: string | null;
  last_contact_type: Database["public"]["Enums"]["interaction_type"] | null;
};

/**
 * "Forslag til kontakt" on the front page: customers to visit, most urgent first.
 * Each row shows the name, class and how late the visit is, with "Planlæg".
 */
export function Suggestions({ rows, today, canWrite, limit = 5 }: { rows: Row[]; today: string; canWrite: boolean; limit?: number }) {
  const m = useMessages();
  const t = m.today.suggest;
  const { date: formatDate } = useFormat();
  const router = useRouter();
  const [planning, setPlanning] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const shown = showAll ? rows : rows.slice(0, limit);

  if (rows.length === 0) return <p className="text-ink-muted">{t.allOnTime}</p>;
  return (
    <>
      {notice && <Notice kind="success" className="mb-3">{notice}</Notice>}
      <ul>
        {shown.map((r) => {
          const since = r.visit_state === "overdue" ? overdueSince(r) : null;
          return (
            <li key={r.id} className="flex items-start gap-3 border-b border-line py-3 last:border-b-0">
              <div className="min-w-0 flex-1">
                <p className="break-words">
                  <Link href={`/kunder/${r.id}`} className="mr-2 font-semibold text-navy hover:underline">{r.name}</Link>
                  {r.customer_class && <span className="inline-block align-middle"><ClassBadge value={r.customer_class} /></span>}
                </p>
                <p className="mt-1 text-sm font-semibold text-overdue"
                  title={since ? t.daysOver(daysBetween(since, today), r.visit_interval_months) : undefined}>
                  {r.visit_state === "never_visited" ? t.never : t.overdueDays(since ? daysBetween(since, today) : 0)}
                </p>
                {r.planned_after_due && r.next_visit_on && (
                  <p className="text-sm text-ink-muted">{t.plannedLate(formatDate(r.next_visit_on))}</p>
                )}
                {planning === r.id && (
                  <form className="mt-2 flex flex-wrap items-end gap-2" action={(fd) => start(async () => {
                    const res = await planVisit(r.id!, null, fd);
                    if (res.ok) {
                      setPlanning(null);
                      setNotice(t.planned(r.name, formatDate(String(fd.get("planned_on")))));
                      router.refresh();
                    }
                  })}>
                    <label htmlFor={`plan-${r.id}`} className="sr-only">{t.dateFor(r.name)}</label>
                    <input id={`plan-${r.id}`} name="planned_on" type="date" defaultValue={addDaysIso(today, 7)} min={today} required
                      className="min-h-11 rounded-control border border-line px-3" />
                    <Button type="submit" disabled={pending}>{m.common.save}</Button>
                    <Button variant="ghost" onClick={() => setPlanning(null)}>{m.common.cancel}</Button>
                  </form>
                )}
              </div>
              {canWrite && planning !== r.id && (
                <Button variant="secondary" className="shrink-0 px-3!" icon={<CalendarPlus size={18} aria-hidden />}
                  aria-label={`${t.plan}${t.at(r.name)}`} onClick={() => setPlanning(r.id)}>
                  {t.planShort}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      {rows.length > limit && (
        <button type="button" aria-expanded={showAll} className="mt-2 inline-flex min-h-11 items-center font-semibold text-navy underline" onClick={() => setShowAll(!showAll)}>
          {showAll ? m.today.showFewer : m.today.showAll(rows.length)}
        </button>
      )}
    </>
  );
}
