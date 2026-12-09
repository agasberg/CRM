"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { useFormat, useMessages } from "@/i18n/client";
import { toOptions } from "@/i18n/messages";
import { bulkUpdateOrganizations, type ActionState } from "@/app/[lang]/(app)/kunder/list-actions";
import { bulkFormId } from "./bulk-form-id";


/**
 * "Ret flere på én gang": change responsible, class, status or market for the
 * ticked customers, or for every customer matching the current filters.
 * The checkboxes in the list belong to this form through form="bulk-edit".
 */
export function BulkEditBar({ users, markets, total, query, competitors = [] }: {
  users: { id: string; full_name: string }[];
  markets: string[];
  /** Indstillinger → Konkurrenter. Inactive ones can only be removed (e.g. to clean up a duplicate). */
  competitors?: { id: string; name: string; is_active: boolean }[];
  total: number;
  query: string;
}) {
  const messages = useMessages();
  const m = messages.customers.bulk;
  const { number: formatNumber } = useFormat();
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
    if (user) parts.push(m.summary.manager(user.full_name));
    const cls = String(fd.get("customer_class") ?? "");
    if (cls) parts.push(m.summary.customerClass(cls));
    const status = String(fd.get("status") ?? "") as keyof typeof messages.labels.organizationStatus;
    if (status) parts.push(m.summary.status(messages.labels.organizationStatus[status]));
    const market = String(fd.get("market") ?? "").trim();
    if (market) parts.push(m.summary.market(market));
    const competitor = f.elements.namedItem("competitor") as HTMLSelectElement | null;
    if (competitor?.value) parts.push(m.summary.competitor(competitor.selectedOptions[0].text));
    setSummary(parts.join(", "));
    setConfirming(true);
  }

  return (
    <section aria-labelledby="bulk-heading" className="mb-4 rounded-card border-2 border-navy bg-white p-4">
      <h2 id="bulk-heading" className="text-lg font-semibold text-navy">{m.heading}</h2>
      <form id={bulkFormId} ref={formRef} action={action} className="mt-3 flex flex-col gap-4" onChange={() => setConfirming(false)}>
        <input type="hidden" name="query" value={query} />
        <fieldset className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <legend className="sr-only">{m.which}</legend>
          <label className="flex min-h-11 items-center gap-2">
            <input type="radio" name="scope" value="selected" checked={scope === "selected"} onChange={() => setScope("selected")} className="h-5 w-5 accent-navy" />
            {m.selected(formatNumber(selected))}
          </label>
          <label className="flex min-h-11 items-center gap-2">
            <input type="radio" name="scope" value="all" checked={scope === "all"} onChange={() => setScope("all")} className="h-5 w-5 accent-navy" />
            {m.all(formatNumber(total))}
          </label>
          {scope === "selected" && (
            <span className="flex gap-2">
              <Button variant="ghost" onClick={() => toggleAll(true)}>{m.selectPage}</Button>
              {selected > 0 && <Button variant="ghost" onClick={() => toggleAll(false)}>{m.deselect}</Button>}
            </span>
          )}
        </fieldset>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Field id="bulk-manager" label={m.manager}>
            <Select id="bulk-manager" name="account_manager_id" placeholder={m.unchanged} options={users.map((u) => ({ value: u.id, label: u.full_name }))} />
          </Field>
          <Field id="bulk-class" label={m.customerClass}>
            <Select id="bulk-class" name="customer_class" placeholder={m.unchanged} options={toOptions(messages.labels.customerClass).map((o) => ({ ...o, label: m.classOption(o.label) }))} />
          </Field>
          <Field id="bulk-status" label={m.status}>
            <Select id="bulk-status" name="status" placeholder={m.unchanged} options={toOptions(messages.labels.organizationStatus)} />
          </Field>
          <Field id="bulk-market" label={m.market}>
            <Input id="bulk-market" name="market" list="bulk-markets" placeholder={m.unchanged} maxLength={100} />
            <datalist id="bulk-markets">{markets.map((m) => <option key={m} value={m} />)}</datalist>
          </Field>
          <Field id="bulk-competitor" label={m.competitor} hint={m.competitorHint} className="sm:col-span-2">
            <Select
              id="bulk-competitor"
              name="competitor"
              placeholder={m.unchanged}
              hint={m.competitorHint}
              options={[]}
              groups={[
                {
                  label: m.competitorGroups.answer,
                  options: (["unknown", "sole_supplier", "clear"] as const).map((v) => ({ value: v, label: m.competitorOptions[v] })),
                },
                {
                  label: m.competitorGroups.add,
                  options: [
                    ...competitors.filter((c) => c.is_active).map((c) => ({ value: `add:${c.id}`, label: m.competitorOptions.add(c.name) })),
                    { value: "own", label: m.competitorOptions.own },
                  ],
                },
                { label: m.competitorGroups.remove, options: competitors.map((c) => ({ value: `remove:${c.id}`, label: m.competitorOptions.remove(c.is_active ? c.name : `${c.name} ${messages.competitors.inactive}`) })) },
              ]}
            />
          </Field>
        </div>
        {state.error && <Notice kind="error">{state.error}</Notice>}
        {state.ok && state.message && <Notice kind="success">{state.message}</Notice>}
        {confirming ? (
          <div className="flex flex-col gap-3 rounded-control bg-navy-tint p-4">
            <p className="font-semibold text-navy">
              {summary
                ? m.confirm(summary, formatNumber(count), count === 1)
                : m.pickChange}
            </p>
            {summary && <p className="text-sm text-ink-muted">{m.logNote}</p>}
            <div className="flex flex-wrap gap-2">
              {summary && count > 0 && (
                <Button type="submit" disabled={pending}>{pending ? m.updating : m.confirmButton(formatNumber(count), count === 1)}</Button>
              )}
              <Button variant="ghost" onClick={() => setConfirming(false)}>{m.undo}</Button>
            </div>
          </div>
        ) : (
          <div>
            <Button variant="secondary" onClick={review} disabled={count === 0}>
              {m.review(formatNumber(count), count === 1)}
            </Button>
          </div>
        )}
      </form>
    </section>
  );
}
