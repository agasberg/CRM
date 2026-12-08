"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { createClient } from "@/lib/supabase/browser";
import { useMessages } from "@/i18n/client";

/** Reached from the "Glemt adgangskode" e-mail (the link logs the user in first). */
export function NewPasswordForm() {
  const router = useRouter();
  const all = useMessages().auth;
  const m = all.newPassword;
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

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
    router.replace(aal?.nextLevel === "aal2" && aal.currentLevel !== "aal2" ? "/login/2fa?next=/i-dag" : "/i-dag");
    router.refresh();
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
      <Button type="submit" size="lg" disabled={pending}>{pending ? m.submitting : m.submit}</Button>
      <Link href="/login/glemt" className="text-sm text-navy underline">{m.newLink}</Link>
    </form>
  );
}
