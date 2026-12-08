"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { customerClassLabel, organizationStatusLabel, toOptions } from "@/i18n/da";
import { bulkUpdateOrganizations, type ActionState } from "@/app/(app)/kunder/list-actions";
import { formatNumber } from "@/lib/format";
import { bulkFormId } from "./bulk-form-id";


/**
 * "Ret flere på én gang": change responsible, class, status or market for the
 * ticked customers, or for every customer matching the current filters.
 * The checkboxes in the list belong to this form through form="bulk-edit".
 */
export function BulkEditBar({ users, markets, total, query }: {
  users: { id: string; full_name: string }[];
  markets: string[];
  total: number;
  query: string;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [selected, setSelected] = useState(0);
  const [scope, setScope] = useState<"selected" | "all">("selected");
  const [confirming, setConfirming] = useState(false);
  const [summary, setSummary] = useState("");
  const [state, action, pending] = useActionState<ActionState, FormData>(async (prev, fd) => {
    const result = await bulkUpdateOrganizations(prev, fd);
    setConfirming(false);
    if (result.ok) {
      formRef.current?.reset();
      document.querySelectorAll<HTMLInputElement>(`input[form="${bulkFormId}"][name="ids"]`).forEach((c) => (c.checked = false));
      setSelected(0);
      setScope("selected");
    }
    return result;
  }, {});

  // Count the ticked boxes in the list (they live outside this component).
  useEffect(() => {
    const count = () => setSelected(document.querySelectorAll(`input[form="${bulkFormId}"][name="ids"]:checked`).length);
    const onChange = (e: Event) => {
      if ((e.target as HTMLInputElement).getAttribute?.("form") === bulkFormId) count();
    };
    document.addEventListener("change", onChange);
    return () => document.removeEventListener("change", onChange);
  }, []);

  const boxes = () => [...document.querySelectorAll<HTMLInputElement>(`input[form="${bulkFormId}"][name="ids"]`)];
  const toggleAll = (on: boolean) => {
    boxes().forEach((c) => (c.checked = on));
    setSelected(on ? boxes().length : 0);
  };
  const count = scope === "all" ? total : selected;

  function review() {
    const f = formRef.current!;
    const fd = new FormData(f);
    const parts: string[] = [];
    const user = users.find((u) => u.id === fd.get("account_manager_id"));
    if (user) parts.push(`kundeansvarlig: ${user.full_name}`);
    const cls = String(fd.get("customer_class") ?? "");
    if (cls) parts.push(`klasse: ${cls}`);
    const status = String(fd.get("status") ?? "") as keyof typeof organizationStatusLabel;
    if (status) parts.push(`status: ${organizationStatusLabel[status]}`);
    const market = String(fd.get("market") ?? "").trim();
    if (market) parts.push(`marked: ${market}`);
    setSummary(parts.join(", "));
    setConfirming(true);
  }

  return (
    <section aria-labelledby="bulk-heading" className="mb-4 rounded-card border-2 border-navy bg-white p-4">
      <h2 id="bulk-heading" className="text-lg font-semibold text-navy">Ret flere kunder på én gang</h2>
      <form id={bulkFormId} ref={formRef} action={action} className="mt-3 flex flex-col gap-4" onChange={() => setConfirming(false)}>
        <input type="hidden" name="query" value={query} />
        <fieldset className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <legend className="sr-only">Hvilke kunder</legend>
          <label className="flex min-h-11 items-center gap-2">
            <input type="radio" name="scope" value="selected" checked={scope === "selected"} onChange={() => setScope("selected")} className="h-5 w-5 accent-navy" />
            De valgte ({formatNumber(selected)})
          </label>
          <label className="flex min-h-11 items-center gap-2">
            <input type="radio" name="scope" value="all" checked={scope === "all"} onChange={() => setScope("all")} className="h-5 w-5 accent-navy" />
            Alle {formatNumber(total)} der matcher søgningen og filtrene
          </label>
          {scope === "selected" && (
            <span className="flex gap-2">
              <Button variant="ghost" onClick={() => toggleAll(true)}>Vælg alle på siden</Button>
              {selected > 0 && <Button variant="ghost" onClick={() => toggleAll(false)}>Fravælg</Button>}
            </span>
          )}
        </fieldset>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field id="bulk-manager" label="Kundeansvarlig">
            <Select id="bulk-manager" name="account_manager_id" placeholder="Uændret" options={users.map((u) => ({ value: u.id, label: u.full_name }))} />
          </Field>
          <Field id="bulk-class" label="Kundeklasse">
            <Select id="bulk-class" name="customer_class" placeholder="Uændret" options={toOptions(customerClassLabel).map((o) => ({ ...o, label: `Klasse ${o.label}` }))} />
          </Field>
          <Field id="bulk-status" label="Status">
            <Select id="bulk-status" name="status" placeholder="Uændret" options={toOptions(organizationStatusLabel)} />
          </Field>
          <Field id="bulk-market" label="Marked / region">
            <Input id="bulk-market" name="market" list="bulk-markets" placeholder="Uændret" maxLength={100} />
            <datalist id="bulk-markets">{markets.map((m) => <option key={m} value={m} />)}</datalist>
          </Field>
        </div>
        {state.error && <Notice kind="error">{state.error}</Notice>}
        {state.ok && state.message && <Notice kind="success">{state.message}</Notice>}
        {confirming ? (
          <div className="flex flex-col gap-3 rounded-control bg-navy-tint p-4">
            <p className="font-semibold text-navy">
              {summary
                ? <>Ændre {summary} for {formatNumber(count)} {count === 1 ? "kunde" : "kunder"}?</>
                : "Vælg mindst én ændring."}
            </p>
            {summary && <p className="text-sm text-ink-muted">Hver ændring kommer i ændringsloggen. Den kan ikke fortrydes med ét klik.</p>}
            <div className="flex flex-wrap gap-2">
              {summary && count > 0 && (
                <Button type="submit" disabled={pending}>{pending ? "Opdaterer …" : `Ja, opdatér ${formatNumber(count)} ${count === 1 ? "kunde" : "kunder"}`}</Button>
              )}
              <Button variant="ghost" onClick={() => setConfirming(false)}>Fortryd</Button>
            </div>
          </div>
        ) : (
          <div>
            <Button variant="secondary" onClick={review} disabled={count === 0}>
              Opdatér {formatNumber(count)} {count === 1 ? "kunde" : "kunder"} …
            </Button>
          </div>
        )}
      </form>
    </section>
  );
}
