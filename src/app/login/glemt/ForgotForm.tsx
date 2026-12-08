"use client";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { createClient } from "@/lib/supabase/browser";

export function ForgotForm() {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get("email") ?? "").trim();
    if (!email) {
      setError("Skriv din e-mail.");
      return;
    }
    setPending(true);
    setError(null);
    const { error: resetError } = await createClient().auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth/bekraeft?next=/login/ny-adgangskode`,
    });
    setPending(false);
    // Same answer whether or not the e-mail exists, so nobody can test which e-mails have a login.
    if (resetError?.status === 429) setError("For mange forsøg. Vent et par minutter, og prøv igen.");
    else setSent(true);
  }

  if (sent) {
    return (
      <div className="flex flex-col gap-4">
        <Notice kind="success">Hvis e-mailen har en adgang, har vi sendt et link til at vælge en ny adgangskode. Linket virker i en time.</Notice>
        <Link href="/login" className="text-navy underline">Tilbage til log ind</Link>
      </div>
    );
  }
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <p className="text-ink-muted">Skriv din e-mail, så sender vi et link til at vælge en ny adgangskode.</p>
      {error && <Notice kind="error">{error}</Notice>}
      <Field id="email" label="E-mail">
        <Input id="email" name="email" type="email" autoComplete="username" required autoFocus />
      </Field>
      <Button type="submit" size="lg" disabled={pending}>{pending ? "Sender …" : "Send link"}</Button>
      <Link href="/login" className="text-sm text-navy underline">Tilbage til log ind</Link>
    </form>
  );
}
