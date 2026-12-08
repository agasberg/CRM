"use client";
import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Field, Input, Select } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { useMessages } from "@/i18n/client";
import { toOptions } from "@/i18n/messages";
import { createFrontPageTask } from "@/app/[lang]/(app)/i-dag/actions";
import type { FieldErrors } from "@/domain/organizations/schema";

type Customer = { id: string; name: string; mine: boolean };

const control =
  "min-h-12 w-full rounded-control border bg-white px-3 pr-8 text-base text-ink hover:border-ink-muted";

/**
 * "Ny opgave" in the calendar on the front page. Creates a reminder for the chosen day,
 * either about a customer or just for yourself (then only you can see it).
 */
export function NewTaskButton({ date, customers }: { date: string; customers: Customer[] }) {
  const m = useMessages();
  const t = m.today.newTask;
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [pending, start] = useTransition();
  const mine = customers.filter((c) => c.mine);
  const others = customers.filter((c) => !c.mine);

  function submit(formData: FormData) {
    start(async () => {
      const res = await createFrontPageTask(formData);
      if (!res.ok) {
        setErrors(res.errors ?? {});
        if (res.message) setMessage({ kind: "error", text: res.message });
        return;
      }
      setErrors({});
      setOpen(false);
      setMessage({ kind: "success", text: res.message ?? t.created });
      router.refresh();
    });
  }

  return (
    <>
      <Button icon={<Plus size={18} aria-hidden />} onClick={() => { setOpen(true); setErrors({}); setMessage(null); }}>
        {t.button}
      </Button>
      {message && !open && <Notice kind={message.kind} className="mt-3 basis-full">{message.text}</Notice>}
      <Dialog open={open} onClose={() => setOpen(false)} title={t.button}>
        <form action={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-2" noValidate>
          {message?.kind === "error" && <Notice kind="error" className="sm:col-span-2">{message.text}</Notice>}
          <Field id="nt-type" label={t.what} error={errors.type}>
            <Select id="nt-type" name="type" defaultValue="reminder" options={toOptions(m.labels.taskType)} />
          </Field>
          <Field id="nt-org" label={t.customer} error={errors.organization_id}
            hint={t.customerHint}>
            <select id="nt-org" name="organization_id" defaultValue="" className={`${control} border-line`}
              aria-describedby="nt-org-hint">
              <option value="">{t.noCustomer}</option>
              {mine.length > 0 && (
                <optgroup label={t.myCustomers}>
                  {mine.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </optgroup>
              )}
              {others.length > 0 && (
                <optgroup label={mine.length > 0 ? t.otherCustomers : t.customers}>
                  {others.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </optgroup>
              )}
            </select>
          </Field>
          <Field id="nt-due" label={t.date} required error={errors.due_on}>
            <Input id="nt-due" name="due_on" type="date" defaultValue={date} error={errors.due_on} />
          </Field>
          <Field id="nt-time" label={t.time} error={errors.due_time}>
            <Input id="nt-time" name="due_time" type="time" error={errors.due_time} />
          </Field>
          <Field id="nt-note" label={t.description} required error={errors.note} className="sm:col-span-2">
            <Input id="nt-note" name="note" error={errors.note} placeholder={t.placeholder} autoFocus />
          </Field>
          <div className="flex flex-wrap justify-end gap-2 sm:col-span-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>{m.common.cancel}</Button>
            <Button type="submit" disabled={pending}>{pending ? m.common.saving : t.create}</Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
