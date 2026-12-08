"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { createClient } from "@/lib/supabase/browser";

/** Runs in the browser, like login, so Supabase's limits apply per user. */
export function SignupForm({ token, email }: { token: string; email: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [checkMail, setCheckMail] = useState(false);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") ?? "");
    if (password !== String(form.get("repeat") ?? "")) {
      setError("De to adgangskoder er ikke ens.");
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
          ? "Adgangskoden er for svag: mindst 10 tegn med store og små bogstaver og tal."
          : signUpError.status === 429
            ? "For mange forsøg. Vent et par minutter, og prøv igen."
            : "Adgangen kunne ikke oprettes. Linket er måske udløbet eller allerede brugt. Bed administratoren om et nyt.",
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
    return <Notice kind="success">Næsten færdig: vi har sendt en e-mail til {email}. Klik på linket i den for at bekræfte din adgang.</Notice>;
  }
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      {error && <Notice kind="error">{error}</Notice>}
      <Field id="email" label="E-mail">
        <Input id="email" type="email" value={email} readOnly autoComplete="username" />
      </Field>
      <Field id="password" label="Adgangskode" hint="Mindst 10 tegn med store og små bogstaver og tal.">
        <Input id="password" name="password" type="password" autoComplete="new-password" required />
      </Field>
      <Field id="repeat" label="Gentag adgangskode">
        <Input id="repeat" name="repeat" type="password" autoComplete="new-password" required />
      </Field>
      <Button type="submit" size="lg" disabled={pending}>{pending ? "Opretter …" : "Opret adgang"}</Button>
    </form>
  );
}
