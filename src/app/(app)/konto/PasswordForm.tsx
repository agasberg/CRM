"use client";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { createClient } from "@/lib/supabase/browser";

export function PasswordForm() {
  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const password = String(data.get("new_password") ?? "");
    if (password !== String(data.get("repeat_password") ?? "")) {
      setMessage({ kind: "error", text: "De to adgangskoder er ikke ens." });
      return;
    }
    setPending(true);
    const { error } = await createClient().auth.updateUser({ password });
    setPending(false);
    if (error) {
      setMessage({
        kind: "error",
        text: error.code === "weak_password"
          ? "Adgangskoden er for svag: mindst 10 tegn med store og små bogstaver og tal."
          : error.code === "reauthentication_needed"
            ? "Log ud og ind igen, og prøv derefter igen."
            : "Adgangskoden kunne ikke ændres.",
      });
      return;
    }
    form.reset();
    setMessage({ kind: "success", text: "Adgangskoden er ændret." });
  }

  return (
    <form onSubmit={onSubmit} className="flex max-w-md flex-col gap-4" noValidate>
      {message && <Notice kind={message.kind}>{message.text}</Notice>}
      <Field id="new_password" label="Ny adgangskode" hint="Mindst 10 tegn med store og små bogstaver og tal.">
        <Input id="new_password" type="password" autoComplete="new-password" minLength={10} required hint="Mindst 10 tegn med store og små bogstaver og tal." />
      </Field>
      <Field id="repeat_password" label="Gentag ny adgangskode">
        <Input id="repeat_password" type="password" autoComplete="new-password" required />
      </Field>
      <div><Button type="submit" disabled={pending}>{pending ? "Gemmer …" : "Skift adgangskode"}</Button></div>
    </form>
  );
}
