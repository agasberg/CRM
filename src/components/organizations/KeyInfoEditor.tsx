"use client";
import { Pencil } from "lucide-react";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/Button";
import { KeyInfoCard } from "@/components/ui/Card";
import { Textarea } from "@/components/ui/Field";
import type { FormState } from "@/app/[lang]/(app)/kunder/actions";
import { useMessages } from "@/i18n/client";

/** "Vigtig info og aftaler" with quick inline editing. */
export function KeyInfoEditor({ value, canWrite, action }: { value: string | null; canWrite: boolean; action: (prev: FormState, fd: FormData) => Promise<FormState> }) {
  const m = useMessages();
  const title = m.common.keyInfoTitle;
  const [editing, setEditing] = useState(false);
  const [state, formAction, pending] = useActionState(async (prev: FormState, fd: FormData) => {
    const result = await action(prev, fd);
    if (result.ok) setEditing(false);
    return result;
  }, {});

  if (editing) {
    return (
      <KeyInfoCard title={title}>
        <form action={formAction} className="flex flex-col gap-3">
          <label htmlFor="key_info" className="sr-only">{title}</label>
          <Textarea id="key_info" rows={6} defaultValue={value ?? ""} autoFocus error={state.errors?.key_info} />
          {state.errors?.key_info && <p className="text-sm font-semibold text-overdue">{state.errors.key_info}</p>}
          <div className="flex gap-2">
            <Button type="submit" disabled={pending}>{pending ? m.common.saving : m.common.save}</Button>
            <Button variant="ghost" onClick={() => setEditing(false)}>{m.common.cancel}</Button>
          </div>
        </form>
      </KeyInfoCard>
    );
  }

  return (
    <KeyInfoCard
      title={title}
      actions={canWrite && (
        <Button variant="ghost" onClick={() => setEditing(true)} icon={<Pencil size={16} aria-hidden />}>
          {m.common.edit}
        </Button>
      )}
    >
      {value ? value : <span className="text-ink-muted">{m.card.page.noKeyInfo}</span>}
    </KeyInfoCard>
  );
}
