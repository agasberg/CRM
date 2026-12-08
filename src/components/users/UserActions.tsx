"use client";
import { ArrowRightLeft, Pencil } from "lucide-react";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Field, Input, Select } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { roleLabel, toOptions } from "@/i18n/da";
import { transferResponsibility, updateUser, type UserActionState } from "@/app/(app)/brugere/actions";

type User = { id: string; full_name: string; email: string; role: "admin" | "sales" | "read_only"; is_active: boolean; customer_count: number };

export function UserActions({ user, colleagues, isMe }: { user: User; colleagues: { id: string; full_name: string }[]; isMe: boolean }) {
  const [dialog, setDialog] = useState<"edit" | "transfer" | null>(null);
  const [key, setKey] = useState(0);
  const openDialog = (d: "edit" | "transfer") => { setKey((k) => k + 1); setDialog(d); };
  return (
    <div className="flex flex-wrap justify-end gap-2">
      <Button variant="ghost" icon={<Pencil size={18} aria-hidden />} onClick={() => openDialog("edit")} aria-label={`Rediger ${user.full_name}`}>
        Rediger
      </Button>
      <Button variant="ghost" icon={<ArrowRightLeft size={18} aria-hidden />} onClick={() => openDialog("transfer")} aria-label={`Overdrag fra ${user.full_name}`}>
        Overdrag
      </Button>
      <Dialog open={dialog === "edit"} onClose={() => setDialog(null)} title={`Rediger ${user.full_name}`}>
        <EditForm key={key} user={user} isMe={isMe} onDone={() => setDialog(null)} />
      </Dialog>
      <Dialog open={dialog === "transfer"} onClose={() => setDialog(null)} title={`Overdrag fra ${user.full_name}`}>
        <TransferForm key={key} user={user} colleagues={colleagues.filter((c) => c.id !== user.id)} onDone={() => setDialog(null)} />
      </Dialog>
    </div>
  );
}

function EditForm({ user, isMe, onDone }: { user: User; isMe: boolean; onDone: () => void }) {
  const [state, action, pending] = useActionState<UserActionState, FormData>(updateUser.bind(null, user.id), {});
  const e = state.errors ?? {};
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      {state.error && <Notice kind="error">{state.error}</Notice>}
      {state.ok && <Notice kind="success">{state.message}</Notice>}
      <p className="text-ink-muted">{user.email}</p>
      <Field id={`name-${user.id}`} label="Navn" required error={e.full_name}>
        <Input id={`name-${user.id}`} name="full_name" defaultValue={user.full_name} error={e.full_name} />
      </Field>
      <Field id={`role-${user.id}`} label="Rolle" required error={e.role}
        hint={isMe ? "Du kan ikke ændre din egen rolle." : "Sælger: ser og redigerer kunder. Læseadgang: kan kun se. Admin: også brugere og indstillinger."}>
        <Select id={`role-${user.id}`} name="role" defaultValue={user.role} options={toOptions(roleLabel)} disabled={isMe} />
      </Field>
      {isMe && <input type="hidden" name="role" value={user.role} />}
      <Field id={`active-${user.id}`} label="Adgang"
        hint={isMe ? undefined : "En deaktiveret bruger kan ikke logge ind. Alt, hvad brugeren har lavet, bliver liggende."}>
        <Select id={`active-${user.id}`} name="is_active" defaultValue={String(user.is_active)} disabled={isMe}
          options={[{ value: "true", label: "Aktiv" }, { value: "false", label: "Deaktiveret" }]} />
      </Field>
      {isMe && <input type="hidden" name="is_active" value="true" />}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>{pending ? "Gemmer …" : "Gem"}</Button>
        <Button variant="ghost" onClick={onDone}>Luk</Button>
      </div>
    </form>
  );
}

function TransferForm({ user, colleagues, onDone }: { user: User; colleagues: { id: string; full_name: string }[]; onDone: () => void }) {
  const [state, action, pending] = useActionState<UserActionState, FormData>(transferResponsibility.bind(null, user.id), {});
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <p>
        Flytter {user.full_name}s <strong>{user.customer_count} kunder</strong> (kundeansvarlig), åbne påmindelser på kunder,
        åbne salgssager og planlagte besøg til en kollega. Afsluttede ting og private påmindelser bliver liggende.
      </p>
      {state.error && <Notice kind="error">{state.error}</Notice>}
      {state.ok && <Notice kind="success">{state.message}</Notice>}
      <Field id={`to-${user.id}`} label="Overdrag til" required error={state.errors?.to}>
        <Select id={`to-${user.id}`} name="to" placeholder="Vælg kollega" options={colleagues.map((c) => ({ value: c.id, label: c.full_name }))} error={state.errors?.to} />
      </Field>
      <div className="flex flex-wrap gap-2">
        {!state.ok && <Button type="submit" disabled={pending}>{pending ? "Overdrager …" : "Overdrag"}</Button>}
        <Button variant="ghost" onClick={onDone}>Luk</Button>
      </div>
    </form>
  );
}
