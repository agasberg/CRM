"use client";
import { Pencil, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card, SectionTitle } from "@/components/ui/Card";
import { Notice } from "@/components/ui/Notice";
import { useMessages } from "@/i18n/client";
import { toDanishIsoDate } from "@/lib/format";
import type { SalesStage } from "@/domain/sales/schema";
import type { SalesCaseRow } from "@/lib/data/sales";
import { SaleSummary } from "./Pipeline";
import { MoveDialog, SalesCaseDialog } from "./SalesDialogs";

type Option = { id: string; name: string };

/** "Salgssager" on the customer card. */
export function CustomerSalesCases({ orgId, currency, cases, contacts, users, currentUserId, canWrite }: {
  orgId: string; currency?: string | null; cases: SalesCaseRow[]; contacts: Option[]; users: Option[]; currentUserId: string; canWrite: boolean;
}) {
  const m = useMessages();
  const t = m.sales;
  const router = useRouter();
  const today = toDanishIsoDate();
  const [edit, setEdit] = useState<{ key: number; sale: SalesCaseRow | null } | null>(null);
  const [move, setMove] = useState<{ sale: SalesCaseRow; target: SalesStage } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showClosed, setShowClosed] = useState(false);
  const open = cases.filter((c) => c.stage !== "closed");
  const closed = cases.filter((c) => c.stage === "closed");
  const done = (text: string) => { setEdit(null); setMove(null); setNotice(text); router.refresh(); };

  const row = (s: SalesCaseRow) => (
    <li key={s.id} className="border-b border-line py-3 last:border-b-0">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-bold tracking-[0.08em] text-ink-muted uppercase">{m.labels.salesStage[s.stage]}</p>
          <SaleSummary s={s} today={today} showCustomer={false} />
          {s.contacts?.full_name && <p className="text-sm text-ink-muted">{t.card.contact(s.contacts.full_name)}</p>}
        </div>
        {canWrite && (
          <Button variant="ghost" className="min-h-10 shrink-0 px-2 text-sm" icon={<Pencil size={16} aria-hidden />} onClick={() => setEdit({ key: Date.now(), sale: s })}>
            {m.common.edit}<span className="sr-only"> {s.title}</span>
          </Button>
        )}
      </div>
      {canWrite && s.stage !== "closed" && (
        <div className="mt-2 flex flex-wrap gap-2">
          {s.stage === "lead" && <Button variant="secondary" className="min-h-10 text-sm" onClick={() => setMove({ sale: s, target: "opportunity" })}>{t.card.makeOpportunity}</Button>}
          <Button variant="secondary" className="min-h-10 text-sm" onClick={() => setMove({ sale: s, target: "closed" })}>{t.close}</Button>
        </div>
      )}
    </li>
  );

  return (
    <Card>
      <SectionTitle actions={canWrite && <Button variant="secondary" icon={<Plus size={18} aria-hidden />} onClick={() => setEdit({ key: Date.now(), sale: null })}>{t.newCase}</Button>}>
        {t.card.title}
      </SectionTitle>
      {notice && <Notice kind="success" className="mb-3">{notice}</Notice>}
      {open.length === 0 ? <p className="text-ink-muted">{t.card.noneOpen}</p> : <ul>{open.map(row)}</ul>}
      {closed.length > 0 && (
        <div className="mt-2">
          <button type="button" className="min-h-11 text-sm font-semibold text-navy underline" aria-expanded={showClosed} onClick={() => setShowClosed(!showClosed)}>
            {t.card.toggleClosed(showClosed, closed.length)}
          </button>
          {showClosed && <ul>{closed.map(row)}</ul>}
        </div>
      )}
      {edit && (
        <SalesCaseDialog key={edit.key} existing={edit.sale} organizationId={orgId} defaultCurrency={currency} contacts={contacts} users={users}
          currentUserId={currentUserId} onClose={() => setEdit(null)} onSaved={done} />
      )}
      {move && <MoveDialog sale={move.sale} target={move.target} onClose={() => setMove(null)} onMoved={done} />}
    </Card>
  );
}
