"use client";
import { RefreshCw, XCircle } from "lucide-react";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { ConfirmButton } from "@/components/ui/ConfirmButton";
import { Dialog } from "@/components/ui/Dialog";
import { Notice } from "@/components/ui/Notice";
import { renewInvitation, revokeInvitation, type UserActionState } from "@/app/(app)/brugere/actions";
import { InviteLink } from "./InviteLink";

export function InvitationActions({ id, email, name }: { id: string; email: string; name: string }) {
  const [result, setResult] = useState<UserActionState | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap justify-end gap-2">
      <Button variant="ghost" icon={<RefreshCw size={18} aria-hidden />} disabled={pending}
        onClick={() => start(async () => setResult(await renewInvitation(id)))}>
        Nyt link
      </Button>
      <ConfirmButton label="Træk tilbage" variant="ghost" icon={<XCircle size={18} aria-hidden />}
        title={`Træk invitationen til ${name} tilbage?`} body={<p>Linket holder op med at virke.</p>}
        confirmLabel="Træk tilbage" onConfirm={() => revokeInvitation(id)} />
      <Dialog open={result !== null} onClose={() => setResult(null)} title={`Nyt link til ${name}`}>
        {result?.error ? <Notice kind="error">{result.error}</Notice> : (
          <div className="flex flex-col gap-4">
            {result?.message && <Notice kind="success">{result.message}</Notice>}
            {result?.link && <InviteLink link={result.link} email={email} name={name} />}
          </div>
        )}
        <div className="mt-4"><Button variant="ghost" onClick={() => setResult(null)}>Luk</Button></div>
      </Dialog>
    </div>
  );
}
