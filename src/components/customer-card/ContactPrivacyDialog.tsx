"use client";
import { Download, EyeOff, Trash2 } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Notice } from "@/components/ui/Notice";
import { interactionTypeLabel } from "@/i18n/da";
import { formatDate } from "@/lib/format";
import { anonymizeContact, contactFootprint, deleteContactPermanently } from "@/app/(app)/kunder/[id]/actions";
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
  const [footprint, setFootprint] = useState<Footprint | null>(null);
  const [confirm, setConfirm] = useState<"anonymize" | "delete" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    contactFootprint(contact.id).then(setFootprint).catch(() => setError("Kunne ikke hente oversigten."));
  }, [contact.id]);

  const run = (fn: () => Promise<{ ok: boolean; message?: string }>) =>
    start(async () => {
      const res = await fn();
      if (res.ok) onDone(res.message ?? "Udført.");
      else setError(res.message ?? "Det lykkedes ikke.");
    });

  return (
    <Dialog open onClose={onClose} title={`Persondata: ${contact.full_name}`} wide>
      <div className="flex flex-col gap-5">
        {error && <Notice kind="error">{error}</Notice>}
        <section>
          <h3 className="mb-1 text-base">Eksportér</h3>
          <p className="mb-2 text-ink-muted">Alle oplysninger om personen samt de interaktioner, påmindelser og salgssager, personen er koblet til (JSON-fil).</p>
          <a href={`/api/eksport/kontakt/${contact.id}`} className={buttonClasses("secondary")} download>
            <Download size={18} aria-hidden /> Hent eksport
          </a>
        </section>

        <section>
          <h3 className="mb-1 text-base">Koblet til personen</h3>
          {!footprint ? <p className="text-ink-muted">Henter …</p> : (
            <>
              <p className="text-ink-muted">
                {footprint.interactions.length} interaktioner · {footprint.tasks} påmindelser · {footprint.salesCases} salgssager.
                {footprint.interactions.length > 0 && " Referater og e-mails kan nævne personen ved navn. Gennemgå dem på tidslinjen, og ret eller slet tekst efter behov."}
              </p>
              {footprint.interactions.length > 0 && (
                <ul className="mt-2 max-h-40 overflow-auto rounded-control border border-line p-2 text-sm">
                  {footprint.interactions.map((i) => (
                    <li key={i.id}>{formatDate(i.occurred_on)} · {interactionTypeLabel[i.type as keyof typeof interactionTypeLabel] ?? i.type}{i.subject ? ` · ${i.subject}` : ""}</li>
                  ))}
                </ul>
              )}
            </>
          )}
        </section>

        {!contact.anonymized_at && (
          <section>
            <h3 className="mb-1 text-base">Anonymisér</h3>
            <p className="mb-2 text-ink-muted">
              Navn, e-mail, telefon, titel, afdeling og noter fjernes, også fra ændringsloggen. Tidslinjen bevares med &quot;Anonymiseret kontakt&quot;. Kan ikke fortrydes.
            </p>
            {confirm === "anonymize" ? (
              <div className="flex flex-wrap gap-2">
                <Button variant="danger" disabled={pending} onClick={() => run(() => anonymizeContact(orgId, contact.id))}>Ja, anonymisér {contact.full_name}</Button>
                <Button variant="ghost" onClick={() => setConfirm(null)}>Annullér</Button>
              </div>
            ) : (
              <Button variant="secondary" icon={<EyeOff size={18} aria-hidden />} onClick={() => setConfirm("anonymize")}>Anonymisér</Button>
            )}
          </section>
        )}

        {isAdmin && (
          <section>
            <h3 className="mb-1 text-base">Slet permanent</h3>
            <p className="mb-2 text-ink-muted">
              Personen slettes helt, og koblingerne til interaktioner, påmindelser og salgssager fjernes. Interaktionerne bliver stående på kunden. Kan ikke fortrydes.
            </p>
            {confirm === "delete" ? (
              <div className="flex flex-wrap gap-2">
                <Button variant="danger" disabled={pending} onClick={() => run(() => deleteContactPermanently(orgId, contact.id))}>Ja, slet {contact.full_name} permanent</Button>
                <Button variant="ghost" onClick={() => setConfirm(null)}>Annullér</Button>
              </div>
            ) : (
              <Button variant="danger" icon={<Trash2 size={18} aria-hidden />} onClick={() => setConfirm("delete")}>Slet permanent</Button>
            )}
          </section>
        )}
      </div>
    </Dialog>
  );
}
