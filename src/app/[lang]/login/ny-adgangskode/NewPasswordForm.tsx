"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { createClient } from "@/lib/supabase/browser";
import { useMessages } from "@/i18n/client";
import { pathForStep, twoFactorStep } from "@/lib/two-factor";

/** Reached from the "Glemt adgangskode" e-mail (the link logs the user in first). */
export function NewPasswordForm() {
  const all = useMessages().auth;
  const m = all.newPassword;
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // Users with an authenticator app must enter its code to change the password.
  const [needsCode, setNeedsCode] = useState(false);

  useEffect(() => {
    createClient()
      .auth.mfa.getAuthenticatorAssuranceLevel()
      .then(({ data }) => setNeedsCode(data ? twoFactorStep(data) === "code" : false));
  }, []);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") ?? "");
    if (password !== String(form.get("repeat") ?? "")) {
      setError(all.password.mismatch);
      return;
    }
    setPending(true);
    setError(null);
    const supabase = createClient();
    if (needsCode) {
      const code = String(form.get("code") ?? "").replace(/\s/g, "");
      const { data: factors } = await supabase.auth.mfa.listFactors();
      const factor = factors?.totp.find((f) => f.status === "verified");
      const verified = factor && !(await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code })).error;
      if (!verified) {
        setPending(false);
        setError(m.wrongCode);
        return;
      }
      setNeedsCode(false);
    }
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setPending(false);
    if (updateError) {
      setError(
        updateError.code === "weak_password"
          ? all.password.weak
          : updateError.code === "same_password"
            ? m.samePassword
            : m.linkExpired,
      );
      return;
    }
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    // A full page load, so the app shows the new login state.
    window.location.assign(pathForStep(aal ? twoFactorStep(aal) : "code", "/i-dag"));
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      {error && <Notice kind="error">{error}</Notice>}
      <Field id="password" label={m.password} hint={all.password.hint}>
        <Input id="password" name="password" type="password" autoComplete="new-password" required autoFocus />
      </Field>
      <Field id="repeat" label={m.repeat}>
        <Input id="repeat" name="repeat" type="password" autoComplete="new-password" required />
      </Field>
      {needsCode && (
        <Field id="code" label={m.code} hint={m.codeHint}>
          <Input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required />
        </Field>
      )}
      <Button type="submit" size="lg" disabled={pending}>{pending ? m.submitting : m.submit}</Button>
      <Link href="/login/glemt" className="text-sm text-navy underline">{m.newLink}</Link>
    </form>
  );
}
