"use client";
import { AlarmClock, AlertTriangle, Bell, Check, FileText, Mail, Phone, Plus, RotateCcw, Trash2, CalendarPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, SectionTitle } from "@/components/ui/Card";
import { Field, Input, Select } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { interactionTypeLabel, taskTypeLabel, toOptions } from "@/i18n/da";
import { formatDate, toDanishIsoDate } from "@/lib/format";
import { taskToInteraction } from "@/domain/tasks/schema";
import { completeTask, deleteTask, reopenTask, saveTask } from "@/app/(app)/kunder/[id]/actions";
import type { Task } from "@/lib/data/customer-card";
import type { FieldErrors } from "@/domain/organizations/schema";
import type { ContactLite } from "./types";

const typeIcon: Record<Task["type"], ReactNode> = {
  reminder: <AlarmClock size={18} aria-hidden />,
  call: <Phone size={18} aria-hidden />,
  email: <Mail size={18} aria-hidden />,
  quote: <FileText size={18} aria-hidden />,
  other: <Bell size={18} aria-hidden />,
};

/** Reminders on one customer: create, complete (optionally log), reopen, delete. */
export function TasksSection({ orgId, tasks, contacts, canWrite }: { orgId: string; tasks: Task[]; contacts: ContactLite[]; canWrite: boolean }) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [choosing, setChoosing] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [showDone, setShowDone] = useState(false);
  const [pending, start] = useTransition();
  const today = toDanishIsoDate();
  const open = tasks.filter((t) => !t.completed_at);
  const done = tasks.filter((t) => t.completed_at);
  const contactName = (id: string | null) => contacts.find((c) => c.id === id)?.full_name;

  const run = (fn: () => Promise<{ ok: boolean; message?: string }>, success?: string) =>
    start(async () => {
      const res = await fn();
      setNotice(res.ok ? { kind: "success", text: res.message ?? success ?? "Gemt." } : { kind: "error", text: res.message ?? "Det lykkedes ikke." });
      setChoosing(null);
      router.refresh();
    });

  function create(formData: FormData) {
    start(async () => {
      const res = await saveTask(orgId, null, formData);
      if (!res.ok) {
        setErrors(res.errors ?? {});
        return;
      }
      setErrors({});
      setCreating(false);
      setNotice({ kind: "success", text: res.message ?? "Påmindelsen er gemt." });
      router.refresh();
    });
  }

  const row = (t: Task) => {
    const late = !t.completed_at && t.due_on < today;
    const when = t.due_on === today ? "I dag" : formatDate(t.due_on);
    return (
      <li key={t.id} className="flex flex-col gap-2 border-b border-line py-3 last:border-b-0">
        <div className="flex items-start gap-3">
          {canWrite && !t.completed_at ? (
            <button type="button" onClick={() => setChoosing(choosing === t.id ? null : t.id)} aria-expanded={choosing === t.id}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-control border-2 border-line text-ok hover:border-ok hover:bg-ok-bg"
              aria-label={`Markér som udført: ${t.note}`}>
              <Check size={20} aria-hidden className="opacity-40" />
            </button>
          ) : (
            <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${t.completed_at ? "bg-ok-bg text-ok" : late ? "bg-overdue-bg text-overdue" : "bg-soon-bg text-soon"}`}>
              {t.completed_at ? <Check size={20} aria-hidden /> : typeIcon[t.type]}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className={`font-semibold break-words ${t.completed_at ? "text-ink-muted line-through" : ""}`}>
              {taskTypeLabel[t.type]}: {t.note}
            </p>
            <p className="text-sm text-ink-muted">
              {late ? <Badge tone="overdue" icon={<AlertTriangle size={14} aria-hidden />}>Forfalden {formatDate(t.due_on)}</Badge> : <>{when}{t.due_time ? ` kl. ${t.due_time.slice(0, 5)}` : ""}</>}
              {contactName(t.contact_id) && <> · {contactName(t.contact_id)}</>}
            </p>
          </div>
          <div className="flex shrink-0 gap-1">
            {!t.completed_at && (
              <a href={`/api/kalender/opgave/${t.id}`} download aria-label={`Hent i kalender: ${t.note}`} title="Hent som kalenderfil"
                className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-control text-navy hover:bg-navy-tint">
                <CalendarPlus size={16} aria-hidden />
              </a>
            )}
            {canWrite && (
              <>
              {t.completed_at && (
                <Button variant="ghost" className="min-h-10 px-2 text-sm" icon={<RotateCcw size={16} aria-hidden />} disabled={pending}
                  onClick={() => run(() => reopenTask(orgId, t.id), "Påmindelsen er genåbnet.")}>Genåbn</Button>
              )}
              <Button variant="ghost" className="min-h-10 px-2 text-overdue" disabled={pending} aria-label={`Slet påmindelsen ${t.note}`}
                onClick={() => run(() => deleteTask(orgId, t.id), "Påmindelsen er slettet.")} icon={<Trash2 size={16} aria-hidden />} />
              </>
            )}
          </div>
        </div>
        {choosing === t.id && (
          <div className="ml-14 flex flex-wrap gap-2">
            <Button disabled={pending} onClick={() => run(() => completeTask(orgId, t.id, true))}>
              Udført og log som {interactionTypeLabel[taskToInteraction[t.type]]}
            </Button>
            <Button variant="secondary" disabled={pending} onClick={() => run(() => completeTask(orgId, t.id, false))}>Kun udført</Button>
          </div>
        )}
      </li>
    );
  };

  return (
    <Card>
      <SectionTitle actions={canWrite && !creating && (
        <Button variant="secondary" icon={<Plus size={18} aria-hidden />} onClick={() => setCreating(true)}>Ny påmindelse</Button>
      )}>
        Påmindelser
      </SectionTitle>
      {notice && <Notice kind={notice.kind} className="mb-3">{notice.text}</Notice>}

      {creating && (
        <form action={create} className="mb-4 grid grid-cols-1 gap-3 rounded-control bg-cream p-4 sm:grid-cols-2" noValidate>
          <Field id="task-type" label="Type" error={errors.type}>
            <Select id="task-type" name="type" defaultValue="call" options={toOptions(taskTypeLabel)} />
          </Field>
          <Field id="task-due" label="Dato" error={errors.due_on}>
            <Input id="task-due" name="due_on" type="date" defaultValue={today} error={errors.due_on} />
          </Field>
          <Field id="task-time" label="Klokkeslæt (valgfrit)" error={errors.due_time}>
            <Input id="task-time" name="due_time" type="time" error={errors.due_time} />
          </Field>
          <Field id="task-contact" label="Kontaktperson (valgfri)">
            <Select id="task-contact" name="contact_id" defaultValue="" placeholder="Ingen"
              options={contacts.filter((c) => !c.has_left).map((c) => ({ value: c.id, label: c.full_name }))} />
          </Field>
          <Field id="task-note" label="Hvad skal du gøre?" error={errors.note} className="sm:col-span-2">
            <Input id="task-note" name="note" error={errors.note} placeholder="fx Ring om tilbuddet på fyr" autoFocus />
          </Field>
          <div className="flex gap-2 sm:col-span-2">
            <Button type="submit" disabled={pending}>Gem påmindelse</Button>
            <Button variant="ghost" onClick={() => { setCreating(false); setErrors({}); }}>Annullér</Button>
          </div>
        </form>
      )}

      {open.length === 0 && !creating ? <p className="text-ink-muted">Ingen åbne påmindelser.</p> : <ul>{open.map(row)}</ul>}
      {done.length > 0 && (
        <div className="mt-2">
          <button type="button" className="min-h-11 text-sm font-semibold text-navy underline" aria-expanded={showDone} onClick={() => setShowDone(!showDone)}>
            {showDone ? "Skjul" : "Vis"} udførte (seneste 30 dage)
          </button>
          {showDone && <ul>{done.map(row)}</ul>}
        </div>
      )}
    </Card>
  );
}
