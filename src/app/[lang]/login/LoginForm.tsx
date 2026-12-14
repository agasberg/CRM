"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { createClient } from "@/lib/supabase/browser";
import { safeNextPath } from "@/lib/safe-redirect";
import { useLocale, useMessages } from "@/i18n/client";
import { syncLanguageAfterLogin } from "@/i18n/actions";
import { pathForStep, twoFactorStep } from "@/lib/two-factor";

/**
 * Login runs in the browser so Supabase sees the user's own IP address.
 * Supabase then limits failed login attempts per user (rate limiting).
 */
export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const m = useMessages().auth.login;
  const locale = useLocale();
  // A message from the URL (e.g. after being sent back here) updates while the form stays open.
  const fejl = params.get("fejl");
  const urlError =
    fejl === "adgang"
      ? m.noAccess
      : fejl === "link"
        ? m.linkExpired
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
          ? m.tooMany
          : m.wrong,
      );
      return;
    }
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    const next = safeNextPath(params.get("next"));
    // Everyone must use an authenticator app: set one up, or enter its code.
    const step = aal ? twoFactorStep(aal) : "code";
    if (step !== "done") {
      router.replace(pathForStep(step, next));
      router.refresh();
      return;
    }
    // Show the user's own language; a full page load if it differs from this page.
    if ((await syncLanguageAfterLogin()) !== locale) {
      window.location.assign(next);
      return;
    }
    router.replace(next);
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      {error && <Notice kind="error">{error}</Notice>}
      <Field id="email" label={m.email}>
        <Input id="email" type="email" autoComplete="username" required autoFocus />
      </Field>
      <Field id="password" label={m.password}>
        <Input id="password" type="password" autoComplete="current-password" required />
      </Field>
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? m.submitting : m.submit}
      </Button>
      <Link href="/login/glemt" className="text-sm text-navy underline">{m.forgotLink}</Link>
    </form>
  );
}
