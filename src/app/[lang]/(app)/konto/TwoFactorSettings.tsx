"use client";
import { ShieldCheck } from "lucide-react";
import { useState } from "react";
import { TotpEnrollment } from "@/components/auth/TotpEnrollment";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { createClient } from "@/lib/supabase/browser";
import { TWO_FACTOR_DAYS } from "@/lib/two-factor";
import { useMessages } from "@/i18n/client";

/**
 * Two-factor login is required for everyone, so it cannot be turned off here.
 * A user with a new phone sets up the app on it; the old phone then stops working.
 * Lost the phone? An admin uses "Nulstil 2FA" under Brugere.
 */
export function TwoFactorSettings() {
  const m = useMessages();
  const t = m.account.twoFactor;
  const [changing, setChanging] = useState(false);
  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  async function switched(newFactorId: string) {
    const supabase = createClient();
    const { data } = await supabase.auth.mfa.listFactors();
    for (const f of data?.all ?? []) {
      if (f.id !== newFactorId) await supabase.auth.mfa.unenroll({ factorId: f.id });
    }
    setChanging(false);
    setMessage({ kind: "success", text: t.changed });
  }

  return (
    <div className="flex flex-col gap-4">
      {message && <Notice kind={message.kind}>{message.text}</Notice>}
      <p><Badge tone="ok" icon={<ShieldCheck size={16} aria-hidden />}>{t.on}</Badge></p>
      <p>{t.onNote(TWO_FACTOR_DAYS)}</p>
      {changing ? (
        <TotpEnrollment
          confirmLabel={t.confirmChange}
          onDone={switched}
          onCancel={() => setChanging(false)}
          cancelLabel={m.common.cancel}
        />
      ) : (
        <>
          <p className="text-sm text-ink-muted">{t.lostPhone}</p>
          <div>
            <Button variant="secondary" onClick={() => { setMessage(null); setChanging(true); }}>{t.change}</Button>
          </div>
        </>
      )}
    </div>
  );
}
