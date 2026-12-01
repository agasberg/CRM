"use client";
import { Download, FileText, Trash2, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { Card, SectionTitle } from "@/components/ui/Card";
import { Select } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { cn } from "@/components/ui/cn";
import { documentCategoryLabel, toOptions } from "@/i18n/da";
import { formatDate } from "@/lib/format";
import { ACCEPT_ATTRIBUTE, formatFileSize } from "@/domain/documents/file-types";
import { deleteDocument } from "@/app/(app)/kunder/[id]/actions";
import type { DocumentRow } from "@/lib/data/customer-card";
import { downloadDocument } from "./Timeline";
import { uploadFiles } from "./upload";

/** Documents on the customer: upload (also drag and drop), download, delete. */
export function DocumentsSection({ orgId, documents, canWrite, maxMb }: { orgId: string; documents: DocumentRow[]; canWrite: boolean; maxMb: number }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [category, setCategory] = useState<"agreement" | "quote" | "email" | "other">("other");
  const [dragging, setDragging] = useState(false);
  const [messages, setMessages] = useState<{ ok: boolean; message: string }[]>([]);
  const [pending, start] = useTransition();

  function upload(files: File[]) {
    if (files.length === 0) return;
    start(async () => {
      setMessages([{ ok: true, message: `Uploader ${files.length} fil(er) …` }]);
      setMessages(await uploadFiles(orgId, files, { category }));
      router.refresh();
    });
  }

  return (
    <Card>
      <SectionTitle>Dokumenter</SectionTitle>
      {canWrite && (
        <div
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => { e.preventDefault(); setDragging(false); upload([...e.dataTransfer.files]); }}
          className={cn("mb-4 flex flex-col gap-3 rounded-control border-2 border-dashed p-4", dragging ? "border-navy bg-navy-tint" : "border-line")}
        >
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-36 flex-1">
              <label htmlFor="doc-category" className="text-sm font-semibold">Kategori</label>
              <Select id="doc-category" value={category} onChange={(e) => setCategory(e.target.value as typeof category)} options={toOptions(documentCategoryLabel)} />
            </div>
            <Button icon={<Upload size={18} aria-hidden />} disabled={pending} onClick={() => input.current?.click()}>
              {pending ? "Uploader …" : "Upload"}
            </Button>
          </div>
          <p className="text-sm text-ink-muted">Træk filer hertil. PDF, Office, billeder, .msg og .eml, højst {maxMb} MB. E-mails lægges også på tidslinjen.</p>
          <input ref={input} type="file" multiple accept={ACCEPT_ATTRIBUTE} className="sr-only" tabIndex={-1} aria-hidden
            onChange={(e) => { upload([...(e.target.files ?? [])]); e.target.value = ""; }} />
        </div>
      )}
      {messages.length > 0 && (
        <div className="mb-3 flex flex-col gap-2">
          {messages.map((m, i) => <Notice key={i} kind={m.ok ? "success" : "error"}>{m.message}</Notice>)}
        </div>
      )}
      {documents.length === 0 ? (
        <p className="text-ink-muted">Ingen dokumenter endnu.</p>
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
                <p className="text-sm text-ink-muted">{documentCategoryLabel[d.category]} · {formatFileSize(d.size_bytes)} · {formatDate(d.created_at)}</p>
              </div>
              <Button variant="ghost" className="min-h-10 px-2" aria-label={`Hent ${d.file_name}`} icon={<Download size={18} aria-hidden />}
                onClick={async () => { const err = await downloadDocument(d.id); if (err) setMessages([{ ok: false, message: err }]); }} />
              {canWrite && (
                <Button variant="ghost" className="min-h-10 px-2 text-overdue" aria-label={`Slet ${d.file_name}`} icon={<Trash2 size={18} aria-hidden />} disabled={pending}
                  onClick={() => start(async () => {
                    const res = await deleteDocument(orgId, d.id);
                    setMessages([{ ok: res.ok, message: res.ok ? `${d.file_name} er slettet.` : (res.message ?? "Kunne ikke slette.") }]);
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
