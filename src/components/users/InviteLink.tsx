"use client";
import { Check, Copy, Mail } from "lucide-react";
import { useState } from "react";
import { Button, buttonClasses } from "@/components/ui/Button";
import { useMessages } from "@/i18n/client";

/**
 * Shows a new invitation link once (only its fingerprint is stored), with
 * "Kopiér" and "Send som e-mail" (opens your own mail program).
 */
export function InviteLink({ link, email, name }: { link: string; email: string; name: string }) {
  const t = useMessages().users.invite;
  const [copied, setCopied] = useState(false);
  const body = t.mailBody(name, link);
  const mailto = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(t.mailSubject)}&body=${encodeURIComponent(body)}`;
  return (
    <div className="flex flex-col gap-3 rounded-control bg-navy-tint p-4">
      <p className="font-semibold text-navy">{t.sendTo(name)}</p>
      <label htmlFor="invite-link" className="sr-only">{t.linkLabel}</label>
      <input id="invite-link" readOnly value={link} onFocus={(e) => e.currentTarget.select()}
        className="min-h-11 w-full rounded-control border border-line bg-white px-3 font-mono text-sm" />
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" icon={copied ? <Check size={18} aria-hidden /> : <Copy size={18} aria-hidden />}
          onClick={async () => { await navigator.clipboard.writeText(link); setCopied(true); }}>
          {copied ? t.copied : t.copy}
        </Button>
        <a href={mailto} className={buttonClasses("secondary")}><Mail size={18} aria-hidden /> {t.sendEmail}</a>
      </div>
      <p className="text-sm text-ink-muted">{t.shownOnce(email)}</p>
    </div>
  );
}
