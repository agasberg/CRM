"use client";
import { Download, EyeOff, Trash2 } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Notice } from "@/components/ui/Notice";
import { useFormat, useMessages } from "@/i18n/client";
import { anonymizeContact, contactFootprint, deleteContactPermanently } from "@/app/[lang]/(app)/kunder/[id]/actions";
import type { Contact } from "@/lib/data/customer-card";

type Footprint = Awaited<ReturnType<typeof contactFootprint>>;

/**
 * GDPR for one contact person: export, anonymise, delete permanently (admin).
 * Free text (meeting notes, e-mails) can mention the person, so the linked
 * entries are listed for manual review.
 */
export function ContactPrivacyDialog({ orgId, contact, isAdmin, onClose, onDone }: {
  orgId: string; contact: Contact; isAdmin: boolean; onClose: () => void; onDone: (message: string) => void;
}) {
  const m = useMessages();
  const t = m.card.privacy;
  const { date: formatDate } = useFormat();
  const [footprint, setFootprint] = useState<Footprint | null>(null);
  const [confirm, setConfirm] = useState<"anonymize" | "delete" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    contactFootprint(contact.id).then(setFootprint).catch(() => setError(t.loadFailed));
  }, [contact.id, t.loadFailed]);

  const run = (fn: () => Promise<{ ok: boolean; message?: string }>) =>
    start(async () => {
      const res = await fn();
      if (res.ok) onDone(res.message ?? t.done);
      else setError(res.message ?? t.failed);
    });

  return (
    <Dialog open onClose={onClose} title={t.title(contact.full_name)} wide>
      <div className="flex flex-col gap-5">
        {error && <Notice kind="error">{error}</Notice>}
        <section>
          <h3 className="mb-1 text-base">{t.export}</h3>
          <p className="mb-2 text-ink-muted">{t.exportText}</p>
          <a href={`/api/eksport/kontakt/${contact.id}`} className={buttonClasses("secondary")} download>
            <Download size={18} aria-hidden /> {t.download}
          </a>
        </section>

        <section>
          <h3 className="mb-1 text-base">{t.linked}</h3>
          {!footprint ? <p className="text-ink-muted">{m.common.loading}</p> : (
            <>
              <p className="text-ink-muted">
                {t.counts(footprint.interactions.length, footprint.tasks, footprint.salesCases)}
                {footprint.interactions.length > 0 && t.reviewText}
              </p>
              {footprint.interactions.length > 0 && (
                <ul className="mt-2 max-h-40 overflow-auto rounded-control border border-line p-2 text-sm">
                  {footprint.interactions.map((i) => (
                    <li key={i.id}>{formatDate(i.occurred_on)} · {m.labels.interactionType[i.type as keyof typeof m.labels.interactionType] ?? i.type}{i.subject ? ` · ${i.subject}` : ""}</li>
                  ))}
                </ul>
              )}
            </>
          )}
        </section>

        {!contact.anonymized_at && (
          <section>
            <h3 className="mb-1 text-base">{t.anonymize}</h3>
            <p className="mb-2 text-ink-muted">
              {t.anonymizeText}
            </p>
            {confirm === "anonymize" ? (
              <div className="flex flex-wrap gap-2">
                <Button variant="danger" disabled={pending} onClick={() => run(() => anonymizeContact(orgId, contact.id))}>{t.anonymizeConfirm(contact.full_name)}</Button>
                <Button variant="ghost" onClick={() => setConfirm(null)}>{m.common.cancel}</Button>
              </div>
            ) : (
              <Button variant="secondary" icon={<EyeOff size={18} aria-hidden />} onClick={() => setConfirm("anonymize")}>{t.anonymize}</Button>
            )}
          </section>
        )}

        {isAdmin && (
          <section>
            <h3 className="mb-1 text-base">{t.deletePermanent}</h3>
            <p className="mb-2 text-ink-muted">
              {t.deleteText}
            </p>
            {confirm === "delete" ? (
              <div className="flex flex-wrap gap-2">
                <Button variant="danger" disabled={pending} onClick={() => run(() => deleteContactPermanently(orgId, contact.id))}>{t.deleteConfirm(contact.full_name)}</Button>
                <Button variant="ghost" onClick={() => setConfirm(null)}>{m.common.cancel}</Button>
              </div>
            ) : (
              <Button variant="danger" icon={<Trash2 size={18} aria-hidden />} onClick={() => setConfirm("delete")}>{t.deletePermanent}</Button>
            )}
          </section>
        )}
      </div>
    </Dialog>
  );
}
