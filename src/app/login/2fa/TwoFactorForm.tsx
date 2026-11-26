"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { createClient } from "@/lib/supabase/browser";
import { safeNextPath } from "@/lib/safe-redirect";

export function TwoFactorForm() {
  const router = useRouter();
  const params = useSearchParams();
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
      setPending(false);
      setError("Der er ikke opsat totrinsbekræftelse på din bruger.");
      return;
    }
    const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
    if (verifyError) {
      setPending(false);
      setError("Koden er forkert eller udløbet. Prøv igen med en ny kode.");
      return;
    }
    router.replace(safeNextPath(params.get("next")));
    router.refresh();
  }

  async function cancel() {
    await createClient().auth.signOut();
    router.replace("/login");
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <p>Indtast den 6-cifrede kode fra din godkendelses-app.</p>
      {error && <Notice kind="error">{error}</Notice>}
      <Field id="code" label="Kode">
        <Input id="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={7} required autoFocus />
      </Field>
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Bekræfter …" : "Bekræft"}
      </Button>
      <Button variant="ghost" onClick={cancel}>
        Annullér og log ud
      </Button>
    </form>
  );
}
