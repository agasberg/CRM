"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { createClient } from "@/lib/supabase/browser";
import { safeNextPath } from "@/lib/safe-redirect";
import { useMessages } from "@/i18n/client";
import { syncLanguageAfterLogin } from "@/i18n/actions";

export function TwoFactorForm() {
  const router = useRouter();
  const params = useSearchParams();
  const m = useMessages().auth.twoFactor;
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const code = String(new FormData(event.currentTarget).get("code") ?? "").replace(/\s/g, "");
    const supabase = createClient();
    const { data: factors } = await supabase.auth.mfa.listFactors();
    const factor = factors?.totp.find((f) => f.status === "verified");
    if (!factor) {
      // No app yet (new user, or an admin reset it): set one up first.
      router.replace(`/login/2fa/opsaet?next=${encodeURIComponent(safeNextPath(params.get("next")))}`);
      return;
    }
    const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
    if (verifyError) {
      setPending(false);
      setError(m.wrongCode);
      return;
    }
    const next = safeNextPath(params.get("next"));
    // A full page load: the app's page cache may still hold "go to the 2FA page"
    // for the address, and the user's language may have changed.
    await syncLanguageAfterLogin();
    window.location.assign(next);
  }

  async function cancel() {
    await createClient().auth.signOut();
    router.replace("/login");
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <p>{m.intro}</p>
      {error && <Notice kind="error">{error}</Notice>}
      <Field id="code" label={m.code}>
        <Input id="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={7} required autoFocus />
      </Field>
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? m.submitting : m.submit}
      </Button>
      <Button variant="ghost" onClick={cancel}>
        {m.cancel}
      </Button>
    </form>
  );
}
