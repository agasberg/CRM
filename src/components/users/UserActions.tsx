"use client";
import { ArrowRightLeft, KeyRound, Pencil } from "lucide-react";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/Button";
import { ConfirmButton } from "@/components/ui/ConfirmButton";
import { Dialog } from "@/components/ui/Dialog";
import { Field, Input, Select } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { useMessages } from "@/i18n/client";
import { toOptions } from "@/i18n/messages";
import { resetTwoFactor, transferResponsibility, updateUser, type UserActionState } from "@/app/[lang]/(app)/brugere/actions";

type User = { id: string; full_name: string; email: string; role: "admin" | "sales" | "read_only"; is_active: boolean; customer_count: number; has_two_factor: boolean };

export function UserActions({ user, colleagues, isMe }: { user: User; colleagues: { id: string; full_name: string }[]; isMe: boolean }) {
  const t = useMessages().users;
  const [dialog, setDialog] = useState<"edit" | "transfer" | null>(null);
  const [key, setKey] = useState(0);
  const openDialog = (d: "edit" | "transfer") => { setKey((k) => k + 1); setDialog(d); };
  return (
    <div className="flex flex-wrap justify-end gap-2">
      <Button variant="ghost" icon={<Pencil size={18} aria-hidden />} onClick={() => openDialog("edit")} aria-label={t.edit.title(user.full_name)}>
        {t.edit.button}
      </Button>
      <Button variant="ghost" icon={<ArrowRightLeft size={18} aria-hidden />} onClick={() => openDialog("transfer")} aria-label={t.transfer.title(user.full_name)}>
        {t.transfer.button}
      </Button>
      {!isMe && user.has_two_factor && (
        <ConfirmButton label={t.resetTwoFactor.button} variant="ghost" icon={<KeyRound size={18} aria-hidden />}
          title={t.resetTwoFactor.title(user.full_name)} body={<p>{t.resetTwoFactor.body}</p>}
          confirmLabel={t.resetTwoFactor.confirm} onConfirm={() => resetTwoFactor(user.id)} />
      )}
      <Dialog open={dialog === "edit"} onClose={() => setDialog(null)} title={t.edit.title(user.full_name)}>
        <EditForm key={key} user={user} isMe={isMe} onDone={() => setDialog(null)} />
      </Dialog>
      <Dialog open={dialog === "transfer"} onClose={() => setDialog(null)} title={t.transfer.title(user.full_name)}>
        <TransferForm key={key} user={user} colleagues={colleagues.filter((c) => c.id !== user.id)} onDone={() => setDialog(null)} />
      </Dialog>
    </div>
  );
}

function EditForm({ user, isMe, onDone }: { user: User; isMe: boolean; onDone: () => void }) {
  const m = useMessages();
  const t = m.users;
  const [state, action, pending] = useActionState<UserActionState, FormData>(updateUser.bind(null, user.id), {});
  const e = state.errors ?? {};
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      {state.error && <Notice kind="error">{state.error}</Notice>}
      {state.ok && <Notice kind="success">{state.message}</Notice>}
      <p className="text-ink-muted">{user.email}</p>
      <Field id={`name-${user.id}`} label={t.name} required error={e.full_name}>
        <Input id={`name-${user.id}`} name="full_name" defaultValue={user.full_name} error={e.full_name} />
      </Field>
      <Field id={`role-${user.id}`} label={t.role} required error={e.role}
        hint={isMe ? t.edit.ownRole : t.edit.roleHint}>
        <Select id={`role-${user.id}`} name="role" defaultValue={user.role} options={toOptions(m.labels.role)} disabled={isMe} />
      </Field>
      {isMe && <input type="hidden" name="role" value={user.role} />}
      <Field id={`active-${user.id}`} label={t.edit.access}
        hint={isMe ? undefined : t.edit.accessHint}>
        <Select id={`active-${user.id}`} name="is_active" defaultValue={String(user.is_active)} disabled={isMe}
          options={[{ value: "true", label: t.edit.active }, { value: "false", label: t.deactivated }]} />
      </Field>
      {isMe && <input type="hidden" name="is_active" value="true" />}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>{pending ? m.common.saving : m.common.save}</Button>
        <Button variant="ghost" onClick={onDone}>{m.common.close}</Button>
      </div>
    </form>
  );
}

function TransferForm({ user, colleagues, onDone }: { user: User; colleagues: { id: string; full_name: string }[]; onDone: () => void }) {
  const m = useMessages();
  const t = m.users.transfer;
  const [state, action, pending] = useActionState<UserActionState, FormData>(transferResponsibility.bind(null, user.id), {});
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <p>
        {t.body1(user.full_name)}<strong>{t.bodyCustomers(user.customer_count)}</strong>{t.body2}
      </p>
      {state.error && <Notice kind="error">{state.error}</Notice>}
      {state.ok && <Notice kind="success">{state.message}</Notice>}
      <Field id={`to-${user.id}`} label={t.to} required error={state.errors?.to}>
        <Select id={`to-${user.id}`} name="to" placeholder={t.choose} options={colleagues.map((c) => ({ value: c.id, label: c.full_name }))} error={state.errors?.to} />
      </Field>
      <div className="flex flex-wrap gap-2">
        {!state.ok && <Button type="submit" disabled={pending}>{pending ? t.working : t.button}</Button>}
        <Button variant="ghost" onClick={onDone}>{m.common.close}</Button>
      </div>
    </form>
  );
}
