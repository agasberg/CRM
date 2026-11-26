"use client";
/* eslint-disable @next/next/no-img-element */
import { ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Field, Input } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { createClient } from "@/lib/supabase/browser";

type Enrollment = { factorId: string; qr: string; secret: string };

/**
 * Optional 2FA with an authenticator app (Microsoft Authenticator, Google Authenticator, 1Password …).
 * When enabled, the database refuses data access until the code has been entered.
 */
export function TwoFactorSettings() {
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
      setMessage({ kind: "error", text: "Kunne ikke starte opsætningen." });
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
      setMessage({ kind: "error", text: "Koden er forkert. Prøv med den næste kode fra appen." });
      return;
    }
    setEnrollment(null);
    setMessage({ kind: "success", text: "Totrinsbekræftelse er slået til." });
    await refresh();
  }

  async function disable() {
    if (!factorId) return;
    const { error } = await createClient().auth.mfa.unenroll({ factorId });
    if (error) {
      setMessage({ kind: "error", text: "Kunne ikke slå totrinsbekræftelse fra. Log ud og ind igen med kode, og prøv igen." });
      return;
    }
    setMessage({ kind: "success", text: "Totrinsbekræftelse er slået fra." });
    await refresh();
  }

  if (loading) return <p className="text-ink-muted">Henter …</p>;

  return (
    <div className="flex flex-col gap-4">
      {message && <Notice kind={message.kind}>{message.text}</Notice>}
      {factorId ? (
        <>
          <p><Badge tone="ok" icon={<ShieldCheck size={16} aria-hidden />}>Slået til</Badge></p>
          <p>Du skal indtaste en kode fra din godkendelses-app, hver gang du logger ind.</p>
          <div><Button variant="danger" onClick={disable}>Slå totrinsbekræftelse fra</Button></div>
        </>
      ) : enrollment ? (
        <form onSubmit={verify} className="flex flex-col gap-4">
          <ol className="list-decimal space-y-1 pl-5">
            <li>Åbn din godkendelses-app på telefonen, fx Microsoft Authenticator.</li>
            <li>Scan QR-koden herunder, eller indtast koden manuelt.</li>
            <li>Skriv den 6-cifrede kode, som appen viser.</li>
          </ol>
          <img src={enrollment.qr} alt="QR-kode til godkendelses-app" className="h-48 w-48 rounded-control border border-line bg-white p-2" />
          <p className="text-sm text-ink-muted">Manuel kode: <code className="break-all">{enrollment.secret}</code></p>
          <Field id="totp_code" label="Kode fra appen">
            <Input id="totp_code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required className="max-w-40" />
          </Field>
          <div className="flex gap-2">
            <Button type="submit">Bekræft og slå til</Button>
            <Button variant="ghost" onClick={() => setEnrollment(null)}>Annullér</Button>
          </div>
        </form>
      ) : (
        <>
          <p>Ekstra sikkerhed: ud over adgangskoden skal du indtaste en kode fra en app på din telefon.</p>
          <div><Button variant="secondary" onClick={start}>Slå totrinsbekræftelse til</Button></div>
        </>
      )}
    </div>
  );
}
