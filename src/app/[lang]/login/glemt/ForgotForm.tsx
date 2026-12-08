"use client";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { createClient } from "@/lib/supabase/browser";
import { useMessages } from "@/i18n/client";

export function ForgotForm() {
  const all = useMessages().auth;
  const m = all.forgot;
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get("email") ?? "").trim();
    if (!email) {
      setError(m.emailMissing);
      return;
    }
    setPending(true);
    setError(null);
    const { error: resetError } = await createClient().auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth/bekraeft?next=/login/ny-adgangskode`,
    });
    setPending(false);
    // Same answer whether or not the e-mail exists, so nobody can test which e-mails have a login.
    if (resetError?.status === 429) setError(all.login.tooMany);
    else setSent(true);
  }

  if (sent) {
    return (
      <div className="flex flex-col gap-4">
        <Notice kind="success">{m.sent}</Notice>
        <Link href="/login" className="text-navy underline">{m.back}</Link>
      </div>
    );
  }
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <p className="text-ink-muted">{m.intro}</p>
      {error && <Notice kind="error">{error}</Notice>}
      <Field id="email" label={all.login.email}>
        <Input id="email" name="email" type="email" autoComplete="username" required autoFocus />
      </Field>
      <Button type="submit" size="lg" disabled={pending}>{pending ? m.submitting : m.submit}</Button>
      <Link href="/login" className="text-sm text-navy underline">{m.back}</Link>
    </form>
  );
}
