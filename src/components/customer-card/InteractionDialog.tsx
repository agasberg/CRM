"use client";
import { Car, Mail, MessageSquare, NotebookPen, Paperclip, Phone, Video } from "lucide-react";
import { useState, useTransition, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Field, Input, Textarea } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { cn } from "@/components/ui/cn";
import { interactionTypeLabel } from "@/i18n/da";
import { formatDate, toDanishIsoDate } from "@/lib/format";
import { ACCEPT_ATTRIBUTE } from "@/domain/documents/file-types";
import { saveInteraction } from "@/app/(app)/kunder/[id]/actions";
import type { FieldErrors } from "@/domain/organizations/schema";
import type { ContactLite } from "./types";
import { uploadFiles } from "./upload";

export type InteractionType = "physical_visit" | "virtual_meeting" | "phone" | "email" | "other" | "note";

export const interactionIcon: Record<InteractionType, ReactNode> = {
  physical_visit: <Car size={20} aria-hidden />,
  virtual_meeting: <Video size={20} aria-hidden />,
  phone: <Phone size={20} aria-hidden />,
  email: <Mail size={20} aria-hidden />,
  other: <MessageSquare size={20} aria-hidden />,
  note: <NotebookPen size={20} aria-hidden />,
};

const order: InteractionType[] = ["physical_visit", "virtual_meeting", "phone", "email", "other", "note"];

export type InteractionDraft = {
  id: string;
  type: InteractionType;
  occurred_on: string;
  subject: string | null;
  summary: string | null;
  contact_ids: string[];
};

/**
 * Log an interaction or a note. Three clicks from the customer card:
 * "Log" → choose type → "Gem". Date defaults to today; contacts and files are optional.
 */
export function InteractionDialog({
  orgId,
  contacts,
  open,
  onClose,
  onSaved,
  existing,
  plannedVisits = [],
}: {
  orgId: string;
  contacts: ContactLite[];
  /** Open planned visits; logging a physical visit offers to complete the first one. */
  plannedVisits?: { id: string; planned_on: string }[];
  open: boolean;
  onClose: () => void;
  onSaved: (message: string) => void;
  existing?: InteractionDraft | null;
}) {
  const [type, setType] = useState<InteractionType | null>(existing?.type ?? null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const selectable = contacts.filter((c) => !c.has_left || existing?.contact_ids.includes(c.id));

  function submit(formData: FormData) {
    if (!type) {
      setErrors({ type: "Vælg hvad du vil logge" });
      return;
    }
    formData.set("type", type);
    const files = (formData.getAll("files") as File[]).filter((f) => f.size > 0);
    formData.delete("files");
    start(async () => {
      const res = await saveInteraction(orgId, existing?.id ?? null, formData);
      if (!res.ok) {
        setErrors(res.errors ?? {});
        setMessage(res.message ?? (res.errors ? "Ret de markerede felter." : null));
        return;
      }
      let note = res.message ?? "Gemt.";
      if (files.length && res.id) {
        const uploads = await uploadFiles(orgId, files, { category: "other", interactionId: res.id });
        const failed = uploads.filter((u) => !u.ok);
        note += failed.length ? ` ${failed.map((f) => f.message).join(" ")}` : ` ${files.length} fil(er) vedhæftet.`;
      }
      setErrors({});
      setMessage(null);
      onSaved(note);
    });
  }

  return (
    <Dialog open={open} onClose={onClose} title={existing ? "Rediger" : "Log interaktion eller note"}>
      <form action={submit} className="flex flex-col gap-4" noValidate>
        {message && <Notice kind="error">{message}</Notice>}
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">Hvad vil du logge?</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {order.map((t) => (
              <label
                key={t}
                className={cn(
                  "flex min-h-12 cursor-pointer items-center gap-2 rounded-control border px-3 font-semibold transition-colors has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-navy",
                  type === t ? "border-navy bg-navy text-on-navy" : "border-line bg-white text-navy hover:bg-navy-tint",
                )}
              >
                <input type="radio" name="type_choice" value={t} checked={type === t} onChange={() => { setType(t); setErrors({}); }} className="sr-only" />
                {interactionIcon[t]}
                {interactionTypeLabel[t]}
              </label>
            ))}
          </div>
          {errors.type && <p className="mt-1 text-sm font-semibold text-overdue" role="alert">{errors.type}</p>}
          {type === "physical_visit" && <p className="mt-2 text-sm text-ink-muted">Et fysisk besøg nulstiller besøgsuret for kunden.</p>}
          {type === "physical_visit" && !existing && plannedVisits.length > 0 && (
            <label className="mt-2 flex min-h-11 cursor-pointer items-center gap-3 rounded-control bg-navy-tint px-3 py-2 font-medium text-navy">
              <input type="checkbox" name="complete_planned_visit_id" value={plannedVisits[0].id} defaultChecked className="h-5 w-5 accent-navy" />
              Markér det planlagte besøg {formatDate(plannedVisits[0].planned_on)} som gennemført
            </label>
          )}
        </fieldset>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id="occurred_on" label="Dato" error={errors.occurred_on}>
            <Input id="occurred_on" type="date" defaultValue={existing?.occurred_on ?? toDanishIsoDate()} required error={errors.occurred_on} />
          </Field>
          <Field id="subject" label="Emne (valgfrit)" error={errors.subject}>
            <Input id="subject" defaultValue={existing?.subject ?? ""} error={errors.subject} />
          </Field>
        </div>

        <Field id="summary" label={type === "note" ? "Note" : "Referat / mødenoter"} error={errors.summary}>
          <Textarea id="summary" rows={6} defaultValue={existing?.summary ?? ""} error={errors.summary} />
        </Field>

        {selectable.length > 0 && (
          <fieldset>
            <legend className="mb-1 text-sm font-semibold">Kontaktpersoner (valgfrit)</legend>
            <div className="flex flex-wrap gap-2">
              {selectable.map((c) => (
                <label key={c.id} className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-line px-3 has-[:checked]:border-navy has-[:checked]:bg-navy-tint">
                  <input type="checkbox" name="contact_ids" value={c.id} defaultChecked={existing?.contact_ids.includes(c.id)} className="h-5 w-5 accent-navy" />
                  {c.full_name}
                </label>
              ))}
            </div>
          </fieldset>
        )}

        {!existing && (
          <Field id="files" label="Vedhæft filer (valgfrit)">
            <label htmlFor="files" className="flex min-h-11 cursor-pointer items-center gap-2 rounded-control border border-dashed border-line px-3 text-ink-muted hover:border-navy">
              <Paperclip size={18} aria-hidden />
              <input id="files" name="files" type="file" multiple accept={ACCEPT_ATTRIBUTE} className="w-full text-sm" />
            </label>
          </Field>
        )}

        <div className="sticky bottom-0 -mx-5 flex gap-2 border-t border-line bg-white px-5 pt-3 pb-1">
          <Button type="submit" size="lg" disabled={pending}>{pending ? "Gemmer …" : "Gem"}</Button>
          <Button variant="ghost" size="lg" onClick={onClose}>Annullér</Button>
        </div>
      </form>
    </Dialog>
  );
}
