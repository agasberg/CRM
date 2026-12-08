"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { createClient } from "@/lib/supabase/browser";
import { useMessages } from "@/i18n/client";

/** Runs in the browser, like login, so Supabase's limits apply per user. */
export function SignupForm({ token, email }: { token: string; email: string }) {
  const router = useRouter();
  const all = useMessages().auth;
  const m = all.signup;
  const [error, setError] = useState<string | null>(null);
  const [checkMail, setCheckMail] = useState(false);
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
    const { data, error: signUpError } = await createClient().auth.signUp({
      email,
      password,
      options: { data: { invite_token: token }, emailRedirectTo: `${window.location.origin}/auth/bekraeft?next=/i-dag` },
    });
    setPending(false);
    if (signUpError) {
      setError(
        signUpError.code === "weak_password"
          ? all.password.weak
          : signUpError.status === 429
            ? all.login.tooMany
            : m.failed,
      );
      return;
    }
    if (data.session) {
      router.replace("/i-dag");
      router.refresh();
    } else {
      setCheckMail(true);
    }
  }

  if (checkMail) {
    return <Notice kind="success">{m.checkMail(email)}</Notice>;
  }
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      {error && <Notice kind="error">{error}</Notice>}
      <Field id="email" label={m.email}>
        <Input id="email" type="email" value={email} readOnly autoComplete="username" />
      </Field>
      <Field id="password" label={m.password} hint={all.password.hint}>
        <Input id="password" name="password" type="password" autoComplete="new-password" required />
      </Field>
      <Field id="repeat" label={m.repeat}>
        <Input id="repeat" name="repeat" type="password" autoComplete="new-password" required />
      </Field>
      <Button type="submit" size="lg" disabled={pending}>{pending ? m.submitting : m.submit}</Button>
    </form>
  );
}
