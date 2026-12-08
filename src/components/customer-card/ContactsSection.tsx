"use client";
import { Mail, Pencil, Phone, Plus, ShieldCheck, Smartphone, Star, Trash2 } from "lucide-react";
import { ContactPrivacyDialog } from "./ContactPrivacyDialog";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, SectionTitle } from "@/components/ui/Card";
import { Dialog } from "@/components/ui/Dialog";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/Field";
import { EmptyState, Notice } from "@/components/ui/Notice";
import { useMessages } from "@/i18n/client";
import { toOptions } from "@/i18n/messages";
import { deleteContact, saveContact } from "@/app/[lang]/(app)/kunder/[id]/actions";
import type { Contact } from "@/lib/data/customer-card";
import type { FieldErrors } from "@/domain/organizations/schema";

function ContactDialog({ orgId, contact, onClose, onSaved }: { orgId: string; contact: Contact | null; onClose: () => void; onSaved: (m: string) => void }) {
  const m = useMessages();
  const t = m.card.contacts;
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const c = contact;

  function submit(formData: FormData) {
    start(async () => {
      const res = await saveContact(orgId, c?.id ?? null, formData);
      if (!res.ok) {
        setErrors(res.errors ?? {});
        setMessage(res.message ?? t.fixFields);
        return;
      }
      onSaved(c ? t.saved : t.created);
    });
  }

  return (
    <Dialog open onClose={onClose} title={c ? t.editTitle(c.full_name) : t.new}>
      <form action={submit} className="flex flex-col gap-4" noValidate>
        {message && <Notice kind="error">{message}</Notice>}
        <Field id="full_name" label={t.name} required error={errors.full_name}>
          <Input id="full_name" defaultValue={c?.full_name ?? ""} error={errors.full_name} autoFocus autoComplete="off" />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id="title" label={t.title_} error={errors.title}><Input id="title" defaultValue={c?.title ?? ""} /></Field>
          <Field id="department" label={t.department} error={errors.department}><Input id="department" defaultValue={c?.department ?? ""} /></Field>
          <Field id="email" label={t.email} error={errors.email}><Input id="email" type="email" defaultValue={c?.email ?? ""} error={errors.email} /></Field>
          <Field id="phone" label={t.phone} error={errors.phone}><Input id="phone" type="tel" defaultValue={c?.phone ?? ""} /></Field>
          <Field id="mobile" label={t.mobile} error={errors.mobile}><Input id="mobile" type="tel" defaultValue={c?.mobile ?? ""} /></Field>
          <Field id="buying_role" label={t.buyingRole}>
            <Select id="buying_role" defaultValue={c?.buying_role ?? ""} placeholder={t.notGiven} options={toOptions(m.labels.buyingRole)} />
          </Field>
        </div>
        <div className="flex flex-wrap gap-x-6">
          <Checkbox id="is_primary" label={t.primary} defaultChecked={c?.is_primary ?? false} />
          <Checkbox id="has_left" label={t.hasLeft} defaultChecked={c?.has_left ?? false} />
        </div>
        <Field id="notes" label={t.notes} error={errors.notes}><Textarea id="notes" rows={3} defaultValue={c?.notes ?? ""} /></Field>
        <div className="flex gap-2">
          <Button type="submit" size="lg" disabled={pending}>{pending ? m.common.saving : m.common.save}</Button>
          <Button variant="ghost" size="lg" onClick={onClose}>{m.common.cancel}</Button>
        </div>
      </form>
    </Dialog>
  );
}

export function ContactsSection({ orgId, contacts, canWrite, isAdmin = false }: { orgId: string; contacts: Contact[]; canWrite: boolean; isAdmin?: boolean }) {
  const m = useMessages();
  const t = m.card.contacts;
  const router = useRouter();
  const [dialog, setDialog] = useState<{ key: number; contact: Contact | null } | null>(null);
  const [confirm, setConfirm] = useState<Contact | null>(null);
  const [privacy, setPrivacy] = useState<Contact | null>(null);
  const [notice, setNotice] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [pending, start] = useTransition();
  const [showLeft, setShowLeft] = useState(false);
  const active = contacts.filter((c) => !c.has_left);
  const left = contacts.filter((c) => c.has_left);

  const row = (c: Contact) => (
    <li key={c.id} className="flex flex-col gap-2 border-b border-line py-3 last:border-b-0 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2 font-semibold text-navy">
          {c.full_name}
          {c.is_primary && <Badge tone="navyTint" icon={<Star size={14} aria-hidden />}>{t.primaryBadge}</Badge>}
          {c.has_left && <Badge tone="neutral">{t.leftBadge}</Badge>}
          {c.buying_role && <Badge tone="neutral">{m.labels.buyingRole[c.buying_role]}</Badge>}
        </p>
        {(c.title || c.department) && <p className="text-sm text-ink-muted">{[c.title, c.department].filter(Boolean).join(" · ")}</p>}
        <div className="mt-1 flex flex-wrap gap-x-4 text-sm">
          {c.email && <a href={`mailto:${c.email}`} className="inline-flex min-h-8 items-center gap-1 text-navy underline"><Mail size={14} aria-hidden />{c.email}</a>}
          {c.phone && <a href={`tel:${c.phone}`} className="inline-flex min-h-8 items-center gap-1 text-navy underline"><Phone size={14} aria-hidden />{c.phone}</a>}
          {c.mobile && <a href={`tel:${c.mobile}`} className="inline-flex min-h-8 items-center gap-1 text-navy underline"><Smartphone size={14} aria-hidden />{c.mobile}</a>}
        </div>
        {c.notes && <p className="mt-1 text-sm whitespace-pre-wrap">{c.notes}</p>}
      </div>
      {canWrite && (
        <div className="flex shrink-0 gap-1">
          <Button variant="ghost" className="min-h-10 px-2 text-sm" icon={<Pencil size={16} aria-hidden />}
            onClick={() => setDialog({ key: Date.now(), contact: c })}>{m.common.edit}<span className="sr-only"> {c.full_name}</span></Button>
          <Button variant="ghost" className="min-h-10 px-2 text-sm text-overdue" icon={<Trash2 size={16} aria-hidden />}
            onClick={() => setConfirm(c)}>{m.common.delete}<span className="sr-only"> {c.full_name}</span></Button>
          <Button variant="ghost" className="min-h-10 px-2 text-sm" icon={<ShieldCheck size={16} aria-hidden />}
            onClick={() => setPrivacy(c)} aria-label={t.privacyLabel(c.full_name)}>GDPR</Button>
        </div>
      )}
    </li>
  );

  return (
    <Card>
      <SectionTitle actions={canWrite && <Button variant="secondary" icon={<Plus size={18} aria-hidden />} onClick={() => setDialog({ key: Date.now(), contact: null })}>{t.new}</Button>}>
        {t.title}
      </SectionTitle>
      {notice && <Notice kind={notice.kind} className="mb-3">{notice.text}</Notice>}
      {contacts.length === 0 ? (
        <EmptyState title={t.none} />
      ) : (
        <>
          <ul>{active.map(row)}</ul>
          {left.length > 0 && (
            <div className="mt-2">
              <button type="button" className="min-h-11 font-semibold text-navy underline" aria-expanded={showLeft} onClick={() => setShowLeft(!showLeft)}>
                {t.toggleLeft(showLeft, left.length)}
              </button>
              {showLeft && <ul className="opacity-80">{left.map(row)}</ul>}
            </div>
          )}
        </>
      )}

      {dialog && (
        <ContactDialog key={dialog.key} orgId={orgId} contact={dialog.contact} onClose={() => setDialog(null)}
          onSaved={(text) => { setDialog(null); setNotice({ kind: "success", text }); router.refresh(); }} />
      )}
      {privacy && (
        <ContactPrivacyDialog orgId={orgId} contact={privacy} isAdmin={isAdmin} onClose={() => setPrivacy(null)}
          onDone={(text) => { setPrivacy(null); setNotice({ kind: "success", text }); router.refresh(); }} />
      )}
      {confirm && (
        <Dialog open onClose={() => setConfirm(null)} title={t.deleteTitle(confirm.full_name)}>
          <p className="mb-2">{t.deleteBody}</p>
          <p className="mb-4 text-ink-muted">{t.deleteTip}</p>
          <div className="flex gap-2">
            <Button variant="danger" disabled={pending} onClick={() => start(async () => {
              const res = await deleteContact(orgId, confirm.id);
              setConfirm(null);
              setNotice(res.ok ? { kind: "success", text: t.deleted } : { kind: "error", text: res.message ?? m.card.actions.deleteFailed });
              router.refresh();
            })}>{t.deleteConfirm}</Button>
            <Button variant="ghost" onClick={() => setConfirm(null)}>{m.common.cancel}</Button>
          </div>
        </Dialog>
      )}
    </Card>
  );
}
