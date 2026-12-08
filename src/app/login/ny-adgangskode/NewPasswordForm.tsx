"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { createClient } from "@/lib/supabase/browser";

/** Reached from the "Glemt adgangskode" e-mail (the link logs the user in first). */
export function NewPasswordForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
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
    const supabase = createClient();
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setPending(false);
    if (updateError) {
      setError(
        updateError.code === "weak_password"
          ? "Adgangskoden er for svag: mindst 10 tegn med store og små bogstaver og tal."
          : updateError.code === "same_password"
            ? "Vælg en anden adgangskode end den gamle."
            : "Linket er udløbet. Bed om et nyt under Glemt adgangskode.",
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
      <Field id="password" label="Ny adgangskode" hint="Mindst 10 tegn med store og små bogstaver og tal.">
        <Input id="password" name="password" type="password" autoComplete="new-password" required autoFocus />
      </Field>
      <Field id="repeat" label="Gentag adgangskode">
        <Input id="repeat" name="repeat" type="password" autoComplete="new-password" required />
      </Field>
      <Button type="submit" size="lg" disabled={pending}>{pending ? "Gemmer …" : "Gem ny adgangskode"}</Button>
      <Link href="/login/glemt" className="text-sm text-navy underline">Bed om et nyt link</Link>
    </form>
  );
}
