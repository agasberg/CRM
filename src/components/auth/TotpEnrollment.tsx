"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { createClient } from "@/lib/supabase/browser";
import { useMessages } from "@/i18n/client";

type Enrollment = { factorId: string; qr: string; secret: string };

/**
 * Sets up an authenticator app (Microsoft Authenticator, Google Authenticator, 1Password …):
 * shows a QR code and asks for the first code. Used on the forced setup page after
 * login and under "Min konto" when changing to a new phone.
 * onDone gets the id of the new, verified app.
 */
export function TotpEnrollment({
  confirmLabel,
  onDone,
  onCancel,
  cancelLabel,
}: {
  confirmLabel: string;
  onDone: (factorId: string) => void | Promise<void>;
  onCancel?: () => void;
  cancelLabel?: string;
}) {
  const t = useMessages().account.twoFactor;
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    // Start once, also in React's development double-run.
    if (started.current) return;
    started.current = true;
    (async () => {
      const supabase = createClient();
      // Remove unfinished earlier attempts first.
      const { data: existing } = await supabase.auth.mfa.listFactors();
      for (const f of existing?.all ?? []) {
        if (f.status !== "verified") await supabase.auth.mfa.unenroll({ factorId: f.id });
      }
      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: `App ${new Date().toISOString().slice(0, 19)}`,
      });
      if (error || !data) {
        setError(t.startFailed);
        return;
      }
      setEnrollment({ factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
    })();
  }, [t.startFailed]);

  async function verify(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!enrollment) return;
    setPending(true);
    setError(null);
    const code = String(new FormData(event.currentTarget).get("totp_code") ?? "").replace(/\s/g, "");
    const { error } = await createClient().auth.mfa.challengeAndVerify({ factorId: enrollment.factorId, code });
    if (error) {
      setPending(false);
      setError(t.wrongCode);
      return;
    }
    await onDone(enrollment.factorId);
    setPending(false);
  }

  return (
    <form onSubmit={verify} className="flex flex-col gap-4" noValidate>
      {error && <Notice kind="error">{error}</Notice>}
      <ol className="list-decimal space-y-1 pl-5">
        <li>{t.step1}</li>
        <li>{t.step2}</li>
        <li>{t.step3}</li>
      </ol>
      {enrollment ? (
        <>
          <img src={enrollment.qr} alt={t.qrAlt} className="h-48 w-48 rounded-control border border-line bg-white p-2" />
          <p className="text-sm text-ink-muted">
            {t.manual} <code className="break-all" data-testid="totp-secret">{enrollment.secret}</code>
          </p>
        </>
      ) : (
        !error && <div className="h-48 w-48 animate-pulse rounded-control bg-neutral-bg" aria-hidden />
      )}
      <Field id="totp_code" label={t.code}>
        <Input id="totp_code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required className="max-w-40" />
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending || !enrollment}>{confirmLabel}</Button>
        {onCancel && <Button variant="ghost" onClick={onCancel}>{cancelLabel}</Button>}
      </div>
    </form>
  );
}
