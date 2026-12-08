"use client";
import { Download, FileText, Trash2, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { Card, SectionTitle } from "@/components/ui/Card";
import { Select } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { cn } from "@/components/ui/cn";
import { useFormat, useMessages } from "@/i18n/client";
import { toOptions } from "@/i18n/messages";
import { ACCEPT_ATTRIBUTE, formatFileSize } from "@/domain/documents/file-types";
import { deleteDocument } from "@/app/[lang]/(app)/kunder/[id]/actions";
import type { DocumentRow } from "@/lib/data/customer-card";
import { downloadDocument } from "./Timeline";
import { uploadFiles } from "./upload";

/** Documents on the customer: upload (also drag and drop), download, delete. */
export function DocumentsSection({ orgId, documents, canWrite, maxMb }: { orgId: string; documents: DocumentRow[]; canWrite: boolean; maxMb: number }) {
  const m = useMessages();
  const t = m.card.documents;
  const { date: formatDate, locale } = useFormat();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [category, setCategory] = useState<"agreement" | "quote" | "email" | "other">("other");
  const [dragging, setDragging] = useState(false);
  const [messages, setMessages] = useState<{ ok: boolean; message: string }[]>([]);
  const [pending, start] = useTransition();

  function upload(files: File[]) {
    if (files.length === 0) return;
    start(async () => {
      setMessages([{ ok: true, message: t.uploadingN(files.length) }]);
      setMessages(await uploadFiles(orgId, files, { category }, t));
      router.refresh();
    });
  }

  return (
    <Card>
      <SectionTitle>{t.title}</SectionTitle>
      {canWrite && (
        <div
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => { e.preventDefault(); setDragging(false); upload([...e.dataTransfer.files]); }}
          className={cn("mb-4 flex flex-col gap-3 rounded-control border-2 border-dashed p-4", dragging ? "border-navy bg-navy-tint" : "border-line")}
        >
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-36 flex-1">
              <label htmlFor="doc-category" className="text-sm font-semibold">{t.category}</label>
              <Select id="doc-category" value={category} onChange={(e) => setCategory(e.target.value as typeof category)} options={toOptions(m.labels.documentCategory)} />
            </div>
            <Button icon={<Upload size={18} aria-hidden />} disabled={pending} onClick={() => input.current?.click()}>
              {pending ? t.uploading : t.upload}
            </Button>
          </div>
          <p className="text-sm text-ink-muted">{t.dropHint(maxMb)}</p>
          <input ref={input} type="file" multiple accept={ACCEPT_ATTRIBUTE} className="sr-only" tabIndex={-1} aria-hidden
            onChange={(e) => { upload([...(e.target.files ?? [])]); e.target.value = ""; }} />
        </div>
      )}
      {messages.length > 0 && (
        <div className="mb-3 flex flex-col gap-2">
          {messages.map((x, i) => <Notice key={i} kind={x.ok ? "success" : "error"}>{x.message}</Notice>)}
        </div>
      )}
      {documents.length === 0 ? (
        <p className="text-ink-muted">{t.none}</p>
      ) : (
        <ul>
          {documents.map((d) => (
            <li key={d.id} className="flex items-center gap-3 border-b border-line py-2 last:border-b-0">
              <FileText size={20} aria-hidden className="shrink-0 text-navy" />
              <div className="min-w-0 flex-1">
                <button type="button" className="text-left font-semibold break-all text-navy underline"
                  onClick={async () => { const err = await downloadDocument(d.id); if (err) setMessages([{ ok: false, message: err }]); }}>
                  {d.file_name}
                </button>
                <p className="text-sm text-ink-muted">{m.labels.documentCategory[d.category]} · {formatFileSize(d.size_bytes, locale)} · {formatDate(d.created_at)}</p>
              </div>
              <Button variant="ghost" className="min-h-10 px-2" aria-label={t.download(d.file_name)} icon={<Download size={18} aria-hidden />}
                onClick={async () => { const err = await downloadDocument(d.id); if (err) setMessages([{ ok: false, message: err }]); }} />
              {canWrite && (
                <Button variant="ghost" className="min-h-10 px-2 text-overdue" aria-label={t.delete(d.file_name)} icon={<Trash2 size={18} aria-hidden />} disabled={pending}
                  onClick={() => start(async () => {
                    const res = await deleteDocument(orgId, d.id);
                    setMessages([{ ok: res.ok, message: res.ok ? t.deleted(d.file_name) : (res.message ?? m.card.actions.deleteFailed) }]);
                    router.refresh();
                  })} />
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
