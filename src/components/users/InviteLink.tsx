"use client";
import { Check, Copy, Mail } from "lucide-react";
import { useState } from "react";
import { Button, buttonClasses } from "@/components/ui/Button";

/**
 * Shows a new invitation link once (only its fingerprint is stored), with
 * "Kopiér" and "Send som e-mail" (opens your own mail program).
 */
export function InviteLink({ link, email, name }: { link: string; email: string; name: string }) {
  const [copied, setCopied] = useState(false);
  const body = `Hej ${name}\n\nDu er inviteret til VTI's CRM. Opret din adgang her (linket virker i 14 dage og kan kun bruges én gang):\n\n${link}\n\nVenlig hilsen`;
  const mailto = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent("Invitation til VTI CRM")}&body=${encodeURIComponent(body)}`;
  return (
    <div className="flex flex-col gap-3 rounded-control bg-navy-tint p-4">
      <p className="font-semibold text-navy">Send dette link til {name}:</p>
      <label htmlFor="invite-link" className="sr-only">Invitationslink</label>
      <input id="invite-link" readOnly value={link} onFocus={(e) => e.currentTarget.select()}
        className="min-h-11 w-full rounded-control border border-line bg-white px-3 font-mono text-sm" />
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" icon={copied ? <Check size={18} aria-hidden /> : <Copy size={18} aria-hidden />}
          onClick={async () => { await navigator.clipboard.writeText(link); setCopied(true); }}>
          {copied ? "Kopieret" : "Kopiér link"}
        </Button>
        <a href={mailto} className={buttonClasses("secondary")}><Mail size={18} aria-hidden /> Send som e-mail</a>
      </div>
      <p className="text-sm text-ink-muted">
        Linket vises kun nu. Mister du det, så lav et nyt link i listen over invitationer. Linket virker kun for {email}.
      </p>
    </div>
  );
}
