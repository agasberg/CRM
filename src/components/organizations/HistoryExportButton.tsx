"use client";
import { History } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Checkbox, Field, Input } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { historyParts, historyPeriods, type HistoryPeriod } from "@/domain/organizations/history-export";
import { useMessages } from "@/i18n/client";

/**
 * Admin: "Eksportér historik" – choose a period and what to include, then the
 * browser downloads an Excel file from /api/eksport/historik.
 * `params` decides which customers: { kunde: id } or the customer list's filters.
 */
export function HistoryExportButton({ params, label, description }: { params: Record<string, string>; label: string; description: string }) {
  const messages = useMessages();
  const m = messages.customers.history;
  const x = messages.excel.history;
  const [open, setOpen] = useState(false);
  const [period, setPeriod] = useState<HistoryPeriod>("12m");
  const [error, setError] = useState("");

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    const fd = new FormData(e.currentTarget);
    let problem = "";
    if (fd.getAll("med").length === 0) problem = m.errors.pickPart;
    else if (period === "egen") {
      const from = String(fd.get("fra") ?? "");
      const to = String(fd.get("til") ?? "");
      if (!from || !to) problem = m.errors.pickDates;
      else if (from > to) problem = m.errors.order;
    }
    if (problem) { e.preventDefault(); setError(problem); return; }
    setError("");
    // The download starts in the background; close the dialog shortly after.
    setTimeout(() => setOpen(false), 300);
  }

  return (
    <>
      <button type="button" className={buttonClasses("ghost")} onClick={() => setOpen(true)}>
        <History size={18} aria-hidden /> {label}
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title={m.title}>
        <form method="get" action="/api/eksport/historik" onSubmit={onSubmit} className="flex flex-col gap-5" noValidate>
          <p className="text-ink-muted">{description} {m.intro}</p>
          {Object.entries(params).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}

          <fieldset className="flex flex-col gap-1">
            <legend className="mb-1 font-semibold">{m.period}</legend>
            {historyPeriods.map((value) => (
              <label key={value} className="inline-flex min-h-11 cursor-pointer items-center gap-3">
                <input type="radio" name="periode" value={value} checked={period === value} onChange={() => setPeriod(value)} className="h-5 w-5 accent-navy" />
                {x.periods[value]}
              </label>
            ))}
          </fieldset>
          {period === "egen" && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field id="hist-fra" label={m.from}><Input id="hist-fra" name="fra" type="date" /></Field>
              <Field id="hist-til" label={m.to}><Input id="hist-til" name="til" type="date" /></Field>
            </div>
          )}

          <fieldset className="flex flex-col gap-1">
            <legend className="mb-1 font-semibold">{m.parts}</legend>
            {historyParts.map((value) => (
              <Checkbox key={value} id={`hist-${value}`} name="med" value={value} label={x.parts[value]} defaultChecked />
            ))}
          </fieldset>
          <p className="text-sm text-ink-muted">
            {m.alwaysOpen}
          </p>

          {error && <Notice kind="error">{error}</Notice>}
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={buttonClasses("primary")}>{m.download}</button>
            <Button variant="ghost" onClick={() => setOpen(false)}>{messages.common.cancel}</Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
