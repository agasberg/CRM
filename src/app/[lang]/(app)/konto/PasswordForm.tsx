"use client";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { createClient } from "@/lib/supabase/browser";
import { useMessages } from "@/i18n/client";

export function PasswordForm() {
  const m = useMessages();
  const t = m.account.password;
  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const password = String(data.get("new_password") ?? "");
    if (password !== String(data.get("repeat_password") ?? "")) {
      setMessage({ kind: "error", text: t.mismatch });
      return;
    }
    setPending(true);
    const { error } = await createClient().auth.updateUser({ password });
    setPending(false);
    if (error) {
      setMessage({
        kind: "error",
        text: error.code === "weak_password"
          ? t.weak
          : error.code === "reauthentication_needed"
            ? t.reauth
            : t.failed,
      });
      return;
    }
    form.reset();
    setMessage({ kind: "success", text: t.changed });
  }

  return (
    <form onSubmit={onSubmit} className="flex max-w-md flex-col gap-4" noValidate>
      {message && <Notice kind={message.kind}>{message.text}</Notice>}
      <Field id="new_password" label={t.newPassword} hint={t.hint}>
        <Input id="new_password" type="password" autoComplete="new-password" minLength={10} required hint={t.hint} />
      </Field>
      <Field id="repeat_password" label={t.repeat}>
        <Input id="repeat_password" type="password" autoComplete="new-password" required />
      </Field>
      <div><Button type="submit" disabled={pending}>{pending ? m.common.saving : t.submit}</Button></div>
    </form>
  );
}
