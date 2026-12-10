"use client";
import { AlertTriangle, Check } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { useFormat, useMessages } from "@/i18n/client";
import { taskToInteraction } from "@/domain/tasks/schema";
import { completeTask } from "@/app/[lang]/(app)/kunder/[id]/actions";

type Task = {
  id: string;
  type: "reminder" | "call" | "email" | "quote" | "other";
  due_on: string;
  due_time: string | null;
  note: string;
  organization_id: string | null;
  organizations: { name: string } | null;
  completed_at?: string | null;
};

/**
 * Reminders across customers with "Markér som udført". Used in "Min dag" for the
 * overdue reminders and for the reminders of the chosen day. Done tasks are struck through.
 */
export function DashboardTasks({ tasks, today, canWrite, limit, more }: {
  tasks: Task[];
  today: string;
  canWrite: boolean;
  /** Show only this many until "Vis alle" is pressed. */
  limit?: number;
  /** Text of the "Vis alle" button. */
  more?: string;
}) {
  const m = useMessages();
  const s = m.today.tasks;
  const { date: formatDate } = useFormat();
  const router = useRouter();
  const [choosing, setChoosing] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [pending, start] = useTransition();
  const [all, setAll] = useState(false);
  const shown = limit && !all ? tasks.slice(0, limit) : tasks;
  const tomorrow = new Date(Date.parse(`${today}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);

  return (
    <>
      {notice && <Notice kind={notice.kind} className="mb-3">{notice.text}</Notice>}
      <ul>
        {shown.map((t) => {
          const done = Boolean(t.completed_at);
          const late = !done && t.due_on < today;
          const when = t.due_on === today ? s.today : t.due_on === tomorrow ? s.tomorrow : formatDate(t.due_on);
          return (
            <li key={t.id} className="flex flex-col gap-2 border-b border-line py-3 last:border-b-0">
              <div className="flex items-start gap-3">
                {done && (
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-control bg-ok-bg text-ok" aria-hidden>
                    <Check size={20} />
                  </span>
                )}
                {canWrite && !done && (
                  <button type="button" onClick={() => setChoosing(choosing === t.id ? null : t.id)} aria-expanded={choosing === t.id}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-control border-2 border-line text-ok hover:border-ok hover:bg-ok-bg"
                    aria-label={s.markDone(t.note)}>
                    <Check size={20} aria-hidden className="opacity-40" />
                  </button>
                )}
                <div className="min-w-0 flex-1">
                  <p className={done ? "font-semibold break-words text-ink-muted line-through" : "font-semibold break-words"}>{done && <span className="sr-only">{s.done} </span>}{m.labels.taskType[t.type]}: {t.note}</p>
                  <p className="text-sm text-ink-muted">
                    {t.organization_id
                      ? <Link href={`/kunder/${t.organization_id}`} className="text-navy underline">{t.organizations?.name ?? s.customer}</Link>
                      : <span>{m.today.forMe}</span>}
                    {" · "}
                    {late ? <Badge tone="overdue" icon={<AlertTriangle size={14} aria-hidden />}>{s.overdue(formatDate(t.due_on))}</Badge>
                      : <>{when}{t.due_time ? m.today.at(t.due_time.slice(0, 5)) : ""}</>}
                  </p>
                </div>
              </div>
              {choosing === t.id && (
                <div className="ml-14 flex flex-wrap gap-2">
                  {(t.organization_id ? [true, false] : [false]).map((log) => (
                    <Button key={String(log)} variant={log ? "primary" : "secondary"} disabled={pending}
                      onClick={() => start(async () => {
                        const res = await completeTask(t.organization_id, t.id, log);
                        setNotice({ kind: res.ok ? "success" : "error", text: res.message ?? "" });
                        setChoosing(null);
                        router.refresh();
                      })}>
                      {log ? s.doneAndLog(m.labels.interactionType[taskToInteraction[t.type]]) : t.organization_id ? s.doneOnly : s.markDoneButton}
                    </Button>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {limit && tasks.length > limit && (
        <button type="button" aria-expanded={all} onClick={() => setAll(!all)}
          className="mt-2 inline-flex min-h-11 items-center font-semibold text-navy underline">
          {all ? m.today.showFewer : (more ?? m.today.showAll(tasks.length))}
        </button>
      )}
    </>
  );
}
