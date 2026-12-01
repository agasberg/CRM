"use client";
import { RotateCcw } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState, Notice } from "@/components/ui/Notice";
import { Table, Td, Th, Tr } from "@/components/ui/Table";
import { formatDateTime, formatNumber } from "@/lib/format";
import { rollbackImport } from "@/app/(app)/import/actions";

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
        setMessage({ kind: "success", text: `Importen af ${target.file_name} er rullet tilbage. ${formatNumber(res.organizations_removed ?? 0)} kunder er fjernet.` });
        dialog.current?.close();
      }
    });
  }

  if (batches.length === 0) return <EmptyState title="Ingen importer endnu" />;

  return (
    <>
      {message && <Notice kind={message.kind} className="mb-4">{message.text}</Notice>}
      <Table caption="Tidligere importer" className="max-h-none">
        <thead><tr><Th>Tidspunkt</Th><Th>Fil</Th><Th className="text-right">Importeret</Th><Th className="text-right">Sprunget over</Th><Th>Status</Th><Th><span className="sr-only">Handling</span></Th></tr></thead>
        <tbody>
          {batches.map((b) => (
            <Tr key={b.id}>
              <Td className="whitespace-nowrap">{formatDateTime(b.created_at)}<div className="text-sm text-ink-muted">{b.createdByName}</div></Td>
              <Td>{b.file_name}{b.sheet_names.length > 0 && <div className="text-sm text-ink-muted">{b.sheet_names.join(", ")}</div>}</Td>
              <Td className="text-right tabular">{formatNumber(b.created_count)}</Td>
              <Td className="text-right tabular">{formatNumber(b.skipped_count)}</Td>
              <Td>{b.status === "rolled_back" ? <Badge tone="neutral">Rullet tilbage</Badge> : <Badge tone="ok">Gennemført</Badge>}</Td>
              <Td className="text-right">
                {b.status === "completed" && b.canRollback && b.created_count > 0 && (
                  <Button variant="secondary" icon={<RotateCcw size={16} aria-hidden />} onClick={() => open(b)}>Rul tilbage</Button>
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
            <h2 id="rollback-title" className="mb-2 text-xl">Rul importen tilbage?</h2>
            {changed.length === 0 ? (
              <p className="mb-4">
                De {formatNumber(target.created_count)} kunder fra <strong>{target.file_name}</strong> flyttes til papirkurven sammen med de besøg og noter, importen oprettede.
              </p>
            ) : (
              <div className="mb-4 flex flex-col gap-2">
                <Notice kind="error">
                  {changed.length} {changed.length === 1 ? "kunde er" : "kunder er"} ændret efter importen (rettet, eller har fået kontakter, interaktioner, besøg eller sager):
                </Notice>
                <ul className="max-h-48 list-disc overflow-auto pl-6">
                  {changed.map((c) => <li key={c.id}>{c.name}</li>)}
                </ul>
                <p>Ruller du alligevel tilbage, fjernes de også, inklusive ændringerne.</p>
              </div>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="ghost" autoFocus onClick={() => dialog.current?.close()}>Annullér</Button>
              <Button variant="danger" disabled={pending} onClick={() => confirm(changed.length > 0)}>
                {pending ? "Arbejder …" : changed.length > 0 ? "Rul tilbage alligevel" : "Rul tilbage"}
              </Button>
            </div>
          </>
        )}
      </dialog>
    </>
  );
}
