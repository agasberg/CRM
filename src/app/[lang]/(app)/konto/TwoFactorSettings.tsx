"use client";
/* eslint-disable @next/next/no-img-element */
import { ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Field, Input } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { createClient } from "@/lib/supabase/browser";
import { useMessages } from "@/i18n/client";

type Enrollment = { factorId: string; qr: string; secret: string };

/**
 * Optional 2FA with an authenticator app (Microsoft Authenticator, Google Authenticator, 1Password …).
 * When enabled, the database refuses data access until the code has been entered.
 */
export function TwoFactorSettings() {
  const m = useMessages();
  const t = m.account.twoFactor;
  const [loading, setLoading] = useState(true);
  const [factorId, setFactorId] = useState<string | null>(null);
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  async function refresh() {
    const { data } = await createClient().auth.mfa.listFactors();
    setFactorId(data?.totp.find((f) => f.status === "verified")?.id ?? null);
    setLoading(false);
  }

  useEffect(() => {
    createClient()
      .auth.mfa.listFactors()
      .then(({ data }) => {
        setFactorId(data?.totp.find((f) => f.status === "verified")?.id ?? null);
        setLoading(false);
      });
  }, []);

  async function start() {
    setMessage(null);
    const supabase = createClient();
    // Remove unfinished earlier attempts first.
    const { data: existing } = await supabase.auth.mfa.listFactors();
    for (const f of existing?.all ?? []) {
      if (f.status !== "verified") await supabase.auth.mfa.unenroll({ factorId: f.id });
    }
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `App ${new Date().toISOString().slice(0, 10)}` });
    if (error || !data) {
      setMessage({ kind: "error", text: t.startFailed });
      return;
    }
    setEnrollment({ factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
  }

  async function verify(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!enrollment) return;
    const code = String(new FormData(event.currentTarget).get("totp_code") ?? "").replace(/\s/g, "");
    const { error } = await createClient().auth.mfa.challengeAndVerify({ factorId: enrollment.factorId, code });
    if (error) {
      setMessage({ kind: "error", text: t.wrongCode });
      return;
    }
    setEnrollment(null);
    setMessage({ kind: "success", text: t.enabled });
    await refresh();
  }

  async function disable() {
    if (!factorId) return;
    const { error } = await createClient().auth.mfa.unenroll({ factorId });
    if (error) {
      setMessage({ kind: "error", text: t.disableFailed });
      return;
    }
    setMessage({ kind: "success", text: t.disabled });
    await refresh();
  }

  if (loading) return <p className="text-ink-muted">{m.common.loading}</p>;

  return (
    <div className="flex flex-col gap-4">
      {message && <Notice kind={message.kind}>{message.text}</Notice>}
      {factorId ? (
        <>
          <p><Badge tone="ok" icon={<ShieldCheck size={16} aria-hidden />}>{t.on}</Badge></p>
          <p>{t.onNote}</p>
          <div><Button variant="danger" onClick={disable}>{t.turnOff}</Button></div>
        </>
      ) : enrollment ? (
        <form onSubmit={verify} className="flex flex-col gap-4">
          <ol className="list-decimal space-y-1 pl-5">
            <li>{t.step1}</li>
            <li>{t.step2}</li>
            <li>{t.step3}</li>
          </ol>
          <img src={enrollment.qr} alt={t.qrAlt} className="h-48 w-48 rounded-control border border-line bg-white p-2" />
          <p className="text-sm text-ink-muted">{t.manual} <code className="break-all">{enrollment.secret}</code></p>
          <Field id="totp_code" label={t.code}>
            <Input id="totp_code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required className="max-w-40" />
          </Field>
          <div className="flex gap-2">
            <Button type="submit">{t.confirm}</Button>
            <Button variant="ghost" onClick={() => setEnrollment(null)}>{m.common.cancel}</Button>
          </div>
        </form>
      ) : (
        <>
          <p>{t.offNote}</p>
          <div><Button variant="secondary" onClick={start}>{t.turnOn}</Button></div>
        </>
      )}
    </div>
  );
}
