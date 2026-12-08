"use client";
import { AlertTriangle, ArrowDown, ArrowUp, ArrowUpDown, Pencil, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition, type DragEvent } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { Table, Td, Th, Tr } from "@/components/ui/Table";
import { cn } from "@/components/ui/cn";
import { toDanishIsoDate, type Formatters } from "@/lib/format";
import { useFormat, useMessages } from "@/i18n/client";
import type { SalesStage } from "@/domain/sales/schema";
import type { SalesCaseRow } from "@/lib/data/sales";
import { deleteSalesCase } from "@/app/[lang]/(app)/pipeline/actions";
import { MoveDialog, SalesCaseDialog } from "./SalesDialogs";

type Option = { id: string; name: string };
type CustomerOption = Option & { currency?: string | null };

const outcomeTone = { won: "ok", lost: "overdue", cancelled: "neutral" } as const;

/** Column total per currency (amounts in different currencies are never added together). */
function total(f: Formatters, rows: SalesCaseRow[], stage: SalesStage) {
  return f.moneyTotals(rows.map((r) => ({
    currency: r.currency,
    amount: stage === "closed" ? (r.outcome === "won" ? r.final_amount : null) : r.amount,
  })));
}

/** One card on the board / one row in lists. */
export function SaleSummary({ s, today, showCustomer = true }: { s: SalesCaseRow; today: string; showCustomer?: boolean }) {
  const m = useMessages();
  const { date: formatDate, money: formatMoney } = useFormat();
  const late = s.stage === "opportunity" && s.expected_close_date && s.expected_close_date < today;
  return (
    <div className="min-w-0">
      <p className="font-semibold break-words text-navy">{s.title}</p>
      {showCustomer && (
        <Link href={`/kunder/${s.organization_id}`} className="text-sm break-words text-ink underline" onClick={(e) => e.stopPropagation()}>
          {s.organizations?.name}
        </Link>
      )}
      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        {s.stage === "closed" && s.outcome ? (
          <>
            <Badge tone={outcomeTone[s.outcome]}>{m.labels.salesOutcome[s.outcome]}</Badge>
            {s.outcome === "won" && <span className="font-semibold tabular">{formatMoney(s.final_amount, s.currency)}</span>}
            <span className="text-ink-muted">{formatDate(s.closed_on)}</span>
          </>
        ) : (
          <>
            {s.amount !== null && <span className="font-semibold tabular">{formatMoney(s.amount, s.currency)}</span>}
            {s.expected_close_date && (
              late ? <Badge tone="overdue" icon={<AlertTriangle size={14} aria-hidden />}>{m.sales.lateBadge(formatDate(s.expected_close_date))}</Badge>
                : <span className="text-ink-muted">{m.sales.expectedClose(formatDate(s.expected_close_date))}</span>
            )}
          </>
        )}
      </div>
      {s.stage === "closed" && s.outcome_reason && <p className="mt-1 text-sm text-ink-muted">{s.outcome_reason}</p>}
    </div>
  );
}

export function Pipeline({
  rows, view, users, customers, currentUserId, canWrite,
}: {
  rows: SalesCaseRow[];
  view: "tavle" | "liste";
  users: Option[];
  customers: CustomerOption[];
  currentUserId: string;
  canWrite: boolean;
}) {
  const messages = useMessages();
  const t = messages.sales;
  const l = messages.labels;
  const f = useFormat();
  const { date: formatDate, money: formatMoney } = f;
  const router = useRouter();
  const today = toDanishIsoDate();
  const [move, setMove] = useState<{ sale: SalesCaseRow; target: SalesStage } | null>(null);
  const [edit, setEdit] = useState<{ key: number; sale: SalesCaseRow | null } | null>(null);
  const [notice, setNotice] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [dragOver, setDragOver] = useState<SalesStage | null>(null);
  const [pending, start] = useTransition();
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 }>({ key: "expected_close_date", dir: 1 });
  const userName = (id: string) => users.find((u) => u.id === id)?.name ?? "";

  const done = (text: string) => {
    setMove(null);
    setEdit(null);
    setNotice({ kind: "success", text });
    router.refresh();
  };

  function requestMove(sale: SalesCaseRow, target: SalesStage) {
    if (sale.stage === target && target !== "closed") return;
    setMove({ sale, target });
  }

  function onDrop(ev: DragEvent, target: SalesStage) {
    ev.preventDefault();
    setDragOver(null);
    const sale = rows.find((r) => r.id === ev.dataTransfer.getData("text/plain"));
    if (sale) requestMove(sale, target);
  }

  const sorted = useMemo(() => {
    const val = (r: SalesCaseRow): string | number => {
      switch (sort.key) {
        case "title": return r.title.toLowerCase();
        case "customer": return (r.organizations?.name ?? "").toLowerCase();
        case "stage": return ["lead", "opportunity", "closed"].indexOf(r.stage);
        case "amount": return (r.stage === "closed" ? r.final_amount : r.amount) ?? -1;
        case "owner": return userName(r.owner_id);
        default: return (r[sort.key as keyof SalesCaseRow] as string | null) ?? "9999";
      }
    };
    return [...rows].sort((a, b) => (val(a) < val(b) ? -1 : val(a) > val(b) ? 1 : 0) * sort.dir);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, sort]);

  const moveMenu = (s: SalesCaseRow) => canWrite && (
    <label className="block min-w-0 flex-1">
      <span className="sr-only">{t.moveLabel(s.title)}</span>
      <select
        value=""
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => { if (e.target.value) requestMove(s, e.target.value as SalesStage); }}
        className="min-h-10 w-full rounded-control border border-line bg-white px-2 text-sm text-navy"
      >
        <option value="">{t.moveTo}</option>
        {(["lead", "opportunity", "closed"] as const).filter((k) => k !== s.stage || k === "closed").map((k) => (
          <option key={k} value={k}>{k === "closed" ? (s.stage === "closed" ? t.changeOutcome : t.close) : l.salesStage[k]}</option>
        ))}
      </select>
    </label>
  );

  const actions = (s: SalesCaseRow, compact = false) => canWrite && (
    <div className="flex shrink-0 gap-1">
      <Button variant="ghost" className="min-h-9 px-2 text-sm" icon={<Pencil size={15} aria-hidden />} onClick={() => setEdit({ key: Date.now(), sale: s })}
        aria-label={compact ? t.editNamed(s.title) : undefined}>
        {!compact && <>{messages.common.edit}<span className="sr-only"> {s.title}</span></>}
      </Button>
      <Button variant="ghost" className="min-h-9 px-2 text-sm text-overdue" icon={<Trash2 size={15} aria-hidden />} disabled={pending}
        aria-label={t.deleteNamed(s.title)}
        onClick={() => start(async () => {
          const res = await deleteSalesCase(s.id, s.organization_id);
          setNotice({ kind: res.ok ? "success" : "error", text: res.message ?? "" });
          router.refresh();
        })} />
    </div>
  );

  const sortTh = (key: string, label: string, className?: string) => {
    const active = sort.key === key;
    const Icon = !active ? ArrowUpDown : sort.dir === 1 ? ArrowUp : ArrowDown;
    return (
      <Th className={className} aria-sort={active ? (sort.dir === 1 ? "ascending" : "descending") : "none"}>
        <button type="button" className="inline-flex items-center gap-1 uppercase hover:text-navy"
          onClick={() => setSort({ key, dir: active ? (sort.dir === 1 ? -1 : 1) : 1 })}>
          {label}<Icon size={14} aria-hidden />
        </button>
      </Th>
    );
  };

  return (
    <div className="flex flex-col gap-4">
      {notice && <Notice kind={notice.kind}>{notice.text}</Notice>}
      {canWrite && (
        <div>
          <Button icon={<Plus size={18} aria-hidden />} onClick={() => setEdit({ key: Date.now(), sale: null })}>{t.newCase}</Button>
        </div>
      )}

      {view === "tavle" ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {(["lead", "opportunity", "closed"] as const).map((stage) => {
            const items = rows.filter((r) => r.stage === stage);
            return (
              <section
                key={stage}
                aria-labelledby={`col-${stage}`}
                onDragOver={(e) => { if (canWrite) { e.preventDefault(); setDragOver(stage); } }}
                onDragLeave={() => setDragOver(null)}
                onDrop={(e) => onDrop(e, stage)}
                className={cn("flex min-h-48 flex-col gap-3 rounded-card border bg-white/60 p-3", dragOver === stage ? "border-navy bg-navy-tint" : "border-line")}
              >
                <header className="flex items-baseline justify-between gap-2 px-1">
                  <h2 id={`col-${stage}`} className="text-lg">{l.salesStage[stage]} <span className="text-ink-muted tabular">({items.length})</span></h2>
                  <span className="text-sm font-semibold tabular text-ink-muted">
                    {stage === "closed" ? t.wonTotal(total(f, items, stage)) : stage === "opportunity" ? total(f, items, stage) : ""}
                  </span>
                </header>
                {items.length === 0 && <p className="px-1 text-sm text-ink-muted">{canWrite ? t.dropHere : t.noCases}</p>}
                <ul className="flex flex-col gap-2">
                  {items.map((s) => (
                    <li
                      key={s.id}
                      draggable={canWrite}
                      onDragStart={(e) => { e.dataTransfer.setData("text/plain", s.id); e.dataTransfer.effectAllowed = "move"; }}
                      className={cn("rounded-control border border-line bg-white p-3", canWrite && "cursor-grab active:cursor-grabbing")}
                    >
                      <SaleSummary s={s} today={today} />
                      <p className="mt-1 text-xs text-ink-muted">{userName(s.owner_id)}</p>
                      {canWrite && <div className="mt-2 flex items-center gap-1">{moveMenu(s)}{actions(s, true)}</div>}
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      ) : (
        <Table caption={t.table.caption}>
          <thead>
            <tr>
              {sortTh("title", t.table.title)}
              {sortTh("customer", t.table.customer)}
              {sortTh("stage", t.table.stage)}
              {sortTh("amount", t.table.amount, "text-right")}
              {sortTh("quote_date", t.table.quote)}
              {sortTh("expected_close_date", t.table.expected)}
              {sortTh("closed_on", t.table.closed)}
              {sortTh("owner", t.table.owner)}
              <Th><span className="sr-only">{t.table.actions}</span></Th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((s) => {
              const late = s.stage === "opportunity" && s.expected_close_date && s.expected_close_date < today;
              return (
                <Tr key={s.id}>
                  <Td className="font-semibold text-navy">{s.title}</Td>
                  <Td><Link href={`/kunder/${s.organization_id}`} className="underline">{s.organizations?.name}</Link></Td>
                  <Td>
                    {s.stage === "closed" && s.outcome ? <Badge tone={outcomeTone[s.outcome]}>{l.salesOutcome[s.outcome]}</Badge>
                      : <Badge tone={s.stage === "opportunity" ? "navy" : "navyTint"}>{l.salesStage[s.stage]}</Badge>}
                  </Td>
                  <Td className="text-right whitespace-nowrap tabular">{formatMoney(s.stage === "closed" ? s.final_amount : s.amount, s.currency)}</Td>
                  <Td className="whitespace-nowrap tabular">{formatDate(s.quote_date)}</Td>
                  <Td className={cn("whitespace-nowrap tabular", late && "font-semibold text-overdue")}>
                    {formatDate(s.expected_close_date)}{late && <span className="sr-only">{t.exceeded}</span>}
                  </Td>
                  <Td className="whitespace-nowrap tabular">{formatDate(s.closed_on)}</Td>
                  <Td>{userName(s.owner_id)}</Td>
                  <Td>{actions(s)}</Td>
                </Tr>
              );
            })}
          </tbody>
        </Table>
      )}

      {move && <MoveDialog sale={move.sale} target={move.target} onClose={() => setMove(null)} onMoved={done} />}
      {edit && (
        <SalesCaseDialog key={edit.key} existing={edit.sale} customers={customers} users={users} currentUserId={currentUserId}
          onClose={() => setEdit(null)} onSaved={done} />
      )}
    </div>
  );
}
