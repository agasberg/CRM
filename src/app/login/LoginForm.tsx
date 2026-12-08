"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { createClient } from "@/lib/supabase/browser";
import { safeNextPath } from "@/lib/safe-redirect";

/**
 * Login runs in the browser so Supabase sees the user's own IP address.
 * Supabase then limits failed login attempts per user (rate limiting).
 */
export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  // A message from the URL (e.g. after being sent back here) updates while the form stays open.
  const fejl = params.get("fejl");
  const urlError =
    fejl === "adgang"
      ? "Din bruger har ikke adgang. Kontakt administratoren."
      : fejl === "link"
        ? "Linket er udløbet eller allerede brugt. Prøv igen."
        : null;
  const [formError, setError] = useState<string | null>(null);
  const error = formError ?? urlError;
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const form = new FormData(event.currentTarget);
    const supabase = createClient();
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: String(form.get("email") ?? "").trim(),
      password: String(form.get("password") ?? ""),
    });
    if (signInError) {
      setPending(false);
      setError(
        signInError.status === 429
          ? "For mange forsøg. Vent et par minutter, og prøv igen."
          : "Forkert e-mail eller adgangskode.",
      );
      return;
    }
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    const next = safeNextPath(params.get("next"));
    if (aal?.nextLevel === "aal2" && aal.currentLevel !== "aal2") {
      router.replace(`/login/2fa?next=${encodeURIComponent(next)}`);
    } else {
      router.replace(next);
    }
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      {error && <Notice kind="error">{error}</Notice>}
      <Field id="email" label="E-mail">
        <Input id="email" type="email" autoComplete="username" required autoFocus />
      </Field>
      <Field id="password" label="Adgangskode">
        <Input id="password" type="password" autoComplete="current-password" required />
      </Field>
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Logger ind …" : "Log ind"}
      </Button>
      <Link href="/login/glemt" className="text-sm text-navy underline">Glemt adgangskode?</Link>
    </form>
  );
}
