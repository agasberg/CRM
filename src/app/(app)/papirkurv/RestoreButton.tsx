"use client";
import { RotateCcw } from "lucide-react";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { restoreItem } from "./actions";

export function RestoreButton({ table, id, label }: { table: string; id: string; label: string }) {
  const [pending, start] = useTransition();
  const [done, setDone] = useState<string | null>(null);
  if (done) return <span className="text-sm font-semibold text-ok">{done}</span>;
  return (
    <Button variant="secondary" className="min-h-10" icon={<RotateCcw size={16} aria-hidden />} disabled={pending}
      onClick={() => start(async () => { const r = await restoreItem(table, id); setDone(r.message); })}>
      Gendan<span className="sr-only"> {label}</span>
    </Button>
  );
}
