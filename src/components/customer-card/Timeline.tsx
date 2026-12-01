"use client";
import { Download, MailPlus, Pencil, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, SectionTitle } from "@/components/ui/Card";
import { EmptyState, Notice } from "@/components/ui/Notice";
import { cn } from "@/components/ui/cn";
import { interactionTypeLabel } from "@/i18n/da";
import { formatDate, formatDateTime } from "@/lib/format";
import { formatFileSize } from "@/domain/documents/file-types";
import { deleteInteraction, getDownloadUrl } from "@/app/(app)/kunder/[id]/actions";
import type { TimelineRow } from "@/lib/data/customer-card";
import { InteractionDialog, interactionIcon, type InteractionDraft, type InteractionType } from "./InteractionDialog";
import type { ContactLite, UserLite } from "./types";
import { uploadFiles } from "./upload";

const filters: { key: "all" | InteractionType; label: string }[] = [
  { key: "all", label: "Alle" },
  { key: "physical_visit", label: "Besøg" },
  { key: "virtual_meeting", label: "Møder" },
  { key: "phone", label: "Telefon" },
  { key: "email", label: "E-mail" },
  { key: "note", label: "Noter" },
  { key: "other", label: "Andet" },
];

const iconTone: Record<InteractionType, string> = {
  physical_visit: "bg-navy text-on-navy",
  virtual_meeting: "bg-navy-tint text-navy",
  phone: "bg-navy-tint text-navy",
  email: "bg-navy-tint text-navy",
  other: "bg-neutral-bg text-neutral",
  note: "bg-soon-bg text-soon",
};

export async function downloadDocument(id: string): Promise<string | null> {
  const res = await getDownloadUrl(id);
  if (res.ok && res.url) {
    window.location.href = res.url;
    return null;
  }
  return res.message ?? "Kunne ikke hente filen.";
}

function Summary({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 500;
  return (
    <div>
      <p className="whitespace-pre-wrap break-words">{long && !open ? `${text.slice(0, 500)} …` : text}</p>
      {long && (
        <button type="button" onClick={() => setOpen(!open)} className="mt-1 min-h-11 font-semibold text-navy underline">
          {open ? "Vis mindre" : "Vis hele teksten"}
        </button>
      )}
    </div>
  );
}

export function Timeline({
  orgId,
  items,
  hasMore,
  limit,
  contacts,
  users,
  canWrite,
  currentUserId,
  isAdmin,
  plannedVisits = [],
}: {
  plannedVisits?: { id: string; planned_on: string }[];
  orgId: string;
  items: TimelineRow[];
  hasMore: boolean;
  limit: number;
  contacts: ContactLite[];
  users: UserLite[];
  canWrite: boolean;
  currentUserId: string;
  isAdmin: boolean;
}) {
  const router = useRouter();
  const [filter, setFilter] = useState<"all" | InteractionType>("all");
  const [dialog, setDialog] = useState<{ key: number; existing: InteractionDraft | null } | null>(null);
  const [notice, setNotice] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [pending, start] = useTransition();
  const mailInput = useRef<HTMLInputElement>(null);
  const contactName = (id: string) => contacts.find((c) => c.id === id)?.full_name ?? "Slettet kontakt";
  const userName = (id: string | null) => users.find((u) => u.id === id)?.full_name ?? "";
  const shown = items.filter((i) => filter === "all" || i.type === filter);

  function emailFiles(files: File[]) {
    const mails = files.filter((f) => /\.(msg|eml)$/i.test(f.name));
    if (mails.length === 0) {
      setNotice({ kind: "error", text: "Træk en e-mail (.msg fra Outlook eller .eml) hertil. Andre filer lægges under Dokumenter." });
      return;
    }
    start(async () => {
      setNotice({ kind: "success", text: "Læser e-mail …" });
      const res = await uploadFiles(orgId, mails, { category: "email" });
      setNotice({ kind: res.every((r) => r.ok) ? "success" : "error", text: res.map((r) => r.message).join(" ") });
      router.refresh();
    });
  }

  function remove(id: string) {
    start(async () => {
      const res = await deleteInteraction(orgId, id);
      setNotice(res.ok ? { kind: "success", text: "Slettet." } : { kind: "error", text: res.message ?? "Kunne ikke slette." });
      router.refresh();
    });
  }

  return (
    <Card>
      <div
        onDragOver={(e) => { if (canWrite) { e.preventDefault(); setDragging(true); } }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); if (canWrite) emailFiles([...e.dataTransfer.files]); }}
        className={cn("rounded-card transition-colors", dragging && "bg-navy-tint outline-2 outline-dashed outline-navy")}
      >
        <SectionTitle
          actions={canWrite && (
            <>
              <Button icon={<Plus size={18} aria-hidden />} onClick={() => setDialog({ key: Date.now(), existing: null })}>Log</Button>
              <Button variant="secondary" icon={<MailPlus size={18} aria-hidden />} onClick={() => mailInput.current?.click()} disabled={pending}>
                Tilføj e-mail
              </Button>
              <input ref={mailInput} type="file" accept=".msg,.eml" multiple className="sr-only" tabIndex={-1} aria-hidden
                onChange={(e) => { emailFiles([...(e.target.files ?? [])]); e.target.value = ""; }} />
            </>
          )}
        >
          Tidslinje
        </SectionTitle>
        {canWrite && (
          <p className="-mt-2 mb-4 hidden text-sm text-ink-muted md:block">
            Tip: træk en e-mail direkte fra Outlook ind på tidslinjen, så bliver den lagt på kunden.
          </p>
        )}

        {notice && <Notice kind={notice.kind} className="mb-4">{notice.text}</Notice>}

        <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Filtrér tidslinjen">
          {filters.map((f) => (
            <button key={f.key} type="button" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}
              className={cn("min-h-10 rounded-full border px-3 text-sm font-semibold", filter === f.key ? "border-navy bg-navy text-on-navy" : "border-line bg-white text-navy hover:bg-navy-tint")}>
              {f.label}
            </button>
          ))}
        </div>

        {shown.length === 0 ? (
          <EmptyState title={items.length === 0 ? "Intet logget endnu" : "Intet af denne type"}>
            {items.length === 0 && canWrite ? "Tryk Log for at registrere et besøg, et opkald eller en note." : null}
          </EmptyState>
        ) : (
          <ol className="flex flex-col">
            {shown.map((i) => {
              const mail = i.interaction_emails;
              const files = i.documents.filter((d) => d.upload_status === "ready" && !d.deleted_at);
              const mine = isAdmin || i.owner_id === currentUserId || i.created_by === currentUserId;
              return (
                <li key={i.id} className="flex gap-3 border-b border-line py-4 last:border-b-0">
                  <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-full", iconTone[i.type])}>
                    {interactionIcon[i.type]}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                      <p className="font-semibold text-navy">
                        {interactionTypeLabel[i.type]}
                        {i.subject && <span className="text-ink"> · {i.subject}</span>}
                      </p>
                      <p className="text-sm text-ink-muted tabular">{formatDate(i.occurred_on)}</p>
                    </div>
                    <p className="text-sm text-ink-muted">
                      {userName(i.created_by) || "System"}
                      {i.interaction_contacts.length > 0 && <> · med {i.interaction_contacts.map((c) => contactName(c.contact_id)).join(", ")}</>}
                      {i.source === "data_import" && <> · <Badge tone="neutral" className="text-xs">Importeret</Badge></>}
                    </p>
                    {mail && (
                      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-2 text-sm">
                        {mail.from_address && <><dt className="font-semibold">Fra</dt><dd className="break-words">{mail.from_address}</dd></>}
                        {mail.to_addresses && <><dt className="font-semibold">Til</dt><dd className="break-words">{mail.to_addresses}</dd></>}
                        {mail.cc_addresses && <><dt className="font-semibold">Cc</dt><dd className="break-words">{mail.cc_addresses}</dd></>}
                        {mail.sent_at && <><dt className="font-semibold">Sendt</dt><dd>{formatDateTime(mail.sent_at)}</dd></>}
                      </dl>
                    )}
                    {i.summary && <div className="mt-2"><Summary text={i.summary} /></div>}
                    {files.length > 0 && (
                      <ul className="mt-2 flex flex-wrap gap-2">
                        {files.map((d) => (
                          <li key={d.id}>
                            <button type="button" className="inline-flex min-h-10 items-center gap-2 rounded-control border border-line px-3 text-sm hover:bg-navy-tint"
                              onClick={async () => { const err = await downloadDocument(d.id); if (err) setNotice({ kind: "error", text: err }); }}>
                              <Download size={16} aria-hidden /> {d.file_name} <span className="text-ink-muted">({formatFileSize(d.size_bytes)})</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                    {canWrite && (
                      <div className="mt-2 flex gap-1">
                        <Button variant="ghost" className="min-h-10 px-2 text-sm" icon={<Pencil size={16} aria-hidden />}
                          onClick={() => setDialog({ key: Date.now(), existing: {
                            id: i.id, type: i.type, occurred_on: i.occurred_on, subject: i.subject, summary: i.summary,
                            contact_ids: i.interaction_contacts.map((c) => c.contact_id),
                          } })}>
                          Rediger
                        </Button>
                        {mine && (
                          <Button variant="ghost" className="min-h-10 px-2 text-sm text-overdue" icon={<Trash2 size={16} aria-hidden />} disabled={pending}
                            onClick={() => remove(i.id)}>
                            Slet
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
        {hasMore && (
          <Link href={`?tidslinje=${limit + 50}`} scroll={false} className="mt-2 inline-flex min-h-11 items-center font-semibold text-navy underline">
            Vis ældre
          </Link>
        )}
      </div>

      {dialog && (
        <InteractionDialog
          key={dialog.key}
          orgId={orgId}
          contacts={contacts}
          plannedVisits={plannedVisits}
          open
          existing={dialog.existing}
          onClose={() => setDialog(null)}
          onSaved={(text) => { setDialog(null); setNotice({ kind: "success", text }); router.refresh(); }}
        />
      )}
    </Card>
  );
}
