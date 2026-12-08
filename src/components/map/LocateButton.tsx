"use client";
import { MapPinned } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { useFormat, useMessages } from "@/i18n/client";
import type { LocateState } from "@/app/[lang]/(app)/kort/actions";

/** Looks up a batch of customers that are not on the map yet, then refreshes the map. */
export function LocateButton({ action }: { action: () => Promise<LocateState> }) {
  const m = useMessages().map;
  const f = useFormat();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [result, setResult] = useState<LocateState>(null);

  return (
    <div className="flex flex-col items-start gap-2">
      <Button
        variant="secondary"
        icon={<MapPinned size={18} aria-hidden />}
        disabled={pending}
        onClick={() =>
          start(async () => {
            setResult(await action());
            router.refresh();
          })
        }
      >
        {pending ? m.locating : m.locateButton}
      </Button>
      <div aria-live="polite">
        {result &&
          (result.unavailable && result.found + result.notFound === 0 ? (
            <Notice kind="error">{m.locateUnavailable}</Notice>
          ) : (
            <Notice kind="success">{m.locateDone(f.number(result.found), f.number(result.notFound), f.number(result.remaining))}</Notice>
          ))}
      </div>
    </div>
  );
}
