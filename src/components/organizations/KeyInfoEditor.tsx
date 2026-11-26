"use client";
import { Pencil } from "lucide-react";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/Button";
import { KeyInfoCard } from "@/components/ui/Card";
import { Textarea } from "@/components/ui/Field";
import type { FormState } from "@/app/(app)/kunder/actions";

/** "Vigtig info og aftaler" with quick inline editing. */
export function KeyInfoEditor({ value, canWrite, action }: { value: string | null; canWrite: boolean; action: (prev: FormState, fd: FormData) => Promise<FormState> }) {
  const [editing, setEditing] = useState(false);
  const [state, formAction, pending] = useActionState(async (prev: FormState, fd: FormData) => {
    const result = await action(prev, fd);
    if (result.message === "Gemt") setEditing(false);
    return result;
  }, {});

  if (editing) {
    return (
      <KeyInfoCard>
        <form action={formAction} className="flex flex-col gap-3">
          <label htmlFor="key_info" className="sr-only">Vigtig info og aftaler</label>
          <Textarea id="key_info" rows={6} defaultValue={value ?? ""} autoFocus error={state.errors?.key_info} />
          {state.errors?.key_info && <p className="text-sm font-semibold text-overdue">{state.errors.key_info}</p>}
          <div className="flex gap-2">
            <Button type="submit" disabled={pending}>{pending ? "Gemmer …" : "Gem"}</Button>
            <Button variant="ghost" onClick={() => setEditing(false)}>Annullér</Button>
          </div>
        </form>
      </KeyInfoCard>
    );
  }

  return (
    <KeyInfoCard
      actions={canWrite && (
        <Button variant="ghost" onClick={() => setEditing(true)} icon={<Pencil size={16} aria-hidden />}>
          Rediger
        </Button>
      )}
    >
      {value ? value : <span className="text-ink-muted">Ingen vigtig info endnu.</span>}
    </KeyInfoCard>
  );
}
