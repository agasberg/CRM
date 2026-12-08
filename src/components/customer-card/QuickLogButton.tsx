"use client";
import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { InteractionDialog } from "./InteractionDialog";
import { useMessages } from "@/i18n/client";
import type { ContactLite } from "./types";

/**
 * "Log" button on the customer card. On phones it also floats above the
 * bottom menu, so logging a visit is always one tap away.
 */
export function QuickLogButton({ orgId, contacts, plannedVisits = [] }: { orgId: string; contacts: ContactLite[]; plannedVisits?: { id: string; planned_on: string }[] }) {
  const log = useMessages().card.interaction.log;
  const router = useRouter();
  const [key, setKey] = useState<number | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  return (
    <>
      <Button icon={<Plus size={18} aria-hidden />} onClick={() => setKey(Date.now())}>{log}</Button>
      <button
        type="button"
        onClick={() => setKey(Date.now())}
        className="fixed right-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 inline-flex h-14 items-center gap-2 rounded-full bg-navy px-5 text-lg font-semibold text-on-navy shadow-lg lg:hidden"
      >
        <Plus size={22} aria-hidden /> {log}
      </button>
      {saved && (
        <div className="fixed inset-x-4 bottom-[calc(8.5rem+env(safe-area-inset-bottom))] z-40 shadow-lg lg:inset-x-auto lg:right-6 lg:bottom-6 lg:w-[28rem]">
          <Notice kind="success">{saved}</Notice>
        </div>
      )}
      {key && (
        <InteractionDialog
          key={key}
          orgId={orgId}
          contacts={contacts}
          plannedVisits={plannedVisits}
          open
          onClose={() => setKey(null)}
          onSaved={(m) => {
            setKey(null);
            setSaved(m);
            setTimeout(() => setSaved(null), 6000);
            router.refresh();
          }}
        />
      )}
    </>
  );
}
