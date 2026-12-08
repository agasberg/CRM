"use client";
import { RotateCcw } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState, Notice } from "@/components/ui/Notice";
import { Table, Td, Th, Tr } from "@/components/ui/Table";
import { useFormat, useMessages } from "@/i18n/client";
import { rollbackImport } from "@/app/[lang]/(app)/import/actions";

type Batch = {
  id: string;
  file_name: string;
  sheet_names: string[];
  status: "completed" | "rolled_back";
  row_count: number;
  created_count: number;
  skipped_count: number;
  created_at: string;
  createdByName: string;
  canRollback: boolean;
};

/** Earlier imports, each with a "Rul tilbage" (undo) button. */
export function ImportHistory({ batches }: { batches: Batch[] }) {
  const m = useMessages();
  const t = m.importer.history;
  const f = useFormat();
  const dialog = useRef<HTMLDialogElement>(null);
  const [target, setTarget] = useState<Batch | null>(null);
  const [changed, setChanged] = useState<{ id: string; name: string }[]>([]);
  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [pending, start] = useTransition();

  function open(batch: Batch) {
    setTarget(batch);
    setChanged([]);
    setMessage(null);
    dialog.current?.showModal();
  }

  function confirm(force: boolean) {
    if (!target) return;
    start(async () => {
      const res = await rollbackImport(target.id, force);
      if (res.message) {
        setMessage({ kind: "error", text: res.message });
        dialog.current?.close();
      } else if (!res.rolled_back) {
        setChanged(res.changed);
      } else {
        setMessage({ kind: "success", text: t.rolledBack(target.file_name, f.number(res.organizations_removed ?? 0)) });
        dialog.current?.close();
      }
    });
  }

  if (batches.length === 0) return <EmptyState title={t.none} />;

  return (
    <>
      {message && <Notice kind={message.kind} className="mb-4">{message.text}</Notice>}
      <Table caption={m.importer.previous} className="max-h-none">
        <thead><tr><Th>{t.time}</Th><Th>{t.file}</Th><Th className="text-right">{t.imported}</Th><Th className="text-right">{t.skipped}</Th><Th>{t.status}</Th><Th><span className="sr-only">{t.action}</span></Th></tr></thead>
        <tbody>
          {batches.map((b) => (
            <Tr key={b.id}>
              <Td className="whitespace-nowrap">{f.dateTime(b.created_at)}<div className="text-sm text-ink-muted">{b.createdByName}</div></Td>
              <Td>{b.file_name}{b.sheet_names.length > 0 && <div className="text-sm text-ink-muted">{b.sheet_names.join(", ")}</div>}</Td>
              <Td className="text-right tabular">{f.number(b.created_count)}</Td>
              <Td className="text-right tabular">{f.number(b.skipped_count)}</Td>
              <Td>{b.status === "rolled_back" ? <Badge tone="neutral">{t.statusRolledBack}</Badge> : <Badge tone="ok">{t.statusCompleted}</Badge>}</Td>
              <Td className="text-right">
                {b.status === "completed" && b.canRollback && b.created_count > 0 && (
                  <Button variant="secondary" icon={<RotateCcw size={16} aria-hidden />} onClick={() => open(b)}>{t.rollback}</Button>
                )}
              </Td>
            </Tr>
          ))}
        </tbody>
      </Table>

      <dialog ref={dialog} aria-labelledby="rollback-title"
        className="m-auto w-[min(36rem,calc(100%-2rem))] rounded-card border border-line bg-white p-6 text-ink backdrop:bg-navy-deep/40">
        {target && (
          <>
            <h2 id="rollback-title" className="mb-2 text-xl">{t.confirmTitle}</h2>
            {changed.length === 0 ? (
              <p className="mb-4">
                {t.confirm1(f.number(target.created_count))}<strong>{target.file_name}</strong>{t.confirm2}
              </p>
            ) : (
              <div className="mb-4 flex flex-col gap-2">
                <Notice kind="error">
                  {t.changed(changed.length)}
                </Notice>
                <ul className="max-h-48 list-disc overflow-auto pl-6">
                  {changed.map((c) => <li key={c.id}>{c.name}</li>)}
                </ul>
                <p>{t.changedNote}</p>
              </div>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="ghost" autoFocus onClick={() => dialog.current?.close()}>{m.common.cancel}</Button>
              <Button variant="danger" disabled={pending} onClick={() => confirm(changed.length > 0)}>
                {pending ? m.common.working : changed.length > 0 ? t.rollbackAnyway : t.rollback}
              </Button>
            </div>
          </>
        )}
      </dialog>
    </>
  );
}
