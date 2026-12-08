"use client";
import { UserPlus } from "lucide-react";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Field, Input, Select } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { useMessages } from "@/i18n/client";
import { toOptions } from "@/i18n/messages";
import { createInvitation, type UserActionState } from "@/app/[lang]/(app)/brugere/actions";
import { InviteLink } from "./InviteLink";

export function InviteUser() {
  const t = useMessages().users.invite;
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState(0);
  return (
    <>
      <Button icon={<UserPlus size={18} aria-hidden />} onClick={() => { setKey((k) => k + 1); setOpen(true); }}>{t.button}</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={t.button}>
        <InviteForm key={key} onDone={() => setOpen(false)} />
      </Dialog>
    </>
  );
}

function InviteForm({ onDone }: { onDone: () => void }) {
  const m = useMessages();
  const t = m.users;
  const [state, action, pending] = useActionState<UserActionState, FormData>(createInvitation, {});
  const [sent, setSent] = useState({ email: "", name: "" });
  if (state.ok && state.link) {
    return (
      <div className="flex flex-col gap-4">
        <Notice kind="success">{state.message}</Notice>
        <InviteLink link={state.link} email={sent.email} name={sent.name} />
        <div><Button variant="ghost" onClick={onDone}>{m.common.close}</Button></div>
      </div>
    );
  }
  const e = state.errors ?? {};
  return (
    <form action={action} onSubmit={(ev) => {
      const fd = new FormData(ev.currentTarget);
      setSent({ email: String(fd.get("email") ?? "").trim().toLowerCase(), name: String(fd.get("full_name") ?? "").trim() });
    }} className="flex flex-col gap-4" noValidate>
      <p className="text-ink-muted">{t.invite.intro}</p>
      {state.error && <Notice kind="error">{state.error}</Notice>}
      <Field id="inv-name" label={t.name} required error={e.full_name}>
        <Input id="inv-name" name="full_name" autoComplete="off" error={e.full_name} />
      </Field>
      <Field id="inv-email" label={t.email} required error={e.email}>
        <Input id="inv-email" name="email" type="email" autoComplete="off" error={e.email} />
      </Field>
      <Field id="inv-role" label={t.role} required error={e.role}
        hint={t.invite.roleHint}>
        <Select id="inv-role" name="role" defaultValue="sales" options={toOptions(m.labels.role)} error={e.role} />
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>{pending ? t.invite.creating : t.invite.submit}</Button>
        <Button variant="ghost" onClick={onDone}>{m.common.cancel}</Button>
      </div>
    </form>
  );
}
