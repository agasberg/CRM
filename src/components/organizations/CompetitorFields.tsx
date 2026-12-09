"use client";
import { useState } from "react";
import { Card, SectionTitle } from "@/components/ui/Card";
import { Checkbox, Field, Select, Textarea } from "@/components/ui/Field";
import { useMessages } from "@/i18n/client";
import type { CompetitorStatus } from "@/domain/organizations/competitors";

type Competitor = { id: string; name: string; is_active: boolean };

/**
 * "Konkurrenter og leverandører" on the customer form. One answer:
 * not filled in, don't know, we are the sole supplier, or the suppliers are known
 * (competitors from the list in Indstillinger and/or own production).
 * Ticking a supplier picks "known"; picking another answer clears the ticks.
 */
export function CompetitorFields({
  competitors,
  initial,
  error,
  noteError,
}: {
  competitors: Competitor[];
  initial: { status: string; ids: string[]; main: string; own: boolean; note: string };
  error?: string;
  noteError?: string;
}) {
  const m = useMessages().competitors;
  const [status, setStatus] = useState<CompetitorStatus | "">((initial.status as CompetitorStatus) || "");
  const [ids, setIds] = useState<string[]>(initial.ids);
  const [own, setOwn] = useState(initial.own);
  const [main, setMain] = useState(initial.main);

  // Inactive competitors are only shown when this customer already has them.
  const shown = competitors.filter((c) => c.is_active || ids.includes(c.id));
  const chosen = shown.filter((c) => ids.includes(c.id));
  const label = (c: Competitor) => (c.is_active ? c.name : `${c.name} ${m.inactive}`);

  function choose(next: CompetitorStatus | "") {
    setStatus(next);
    if (next !== "known") {
      setIds([]);
      setOwn(false);
      setMain("");
    }
  }
  function toggle(id: string, on: boolean) {
    const next = on ? [...ids, id] : ids.filter((x) => x !== id);
    setIds(next);
    if (on) setStatus("known");
    if (!next.includes(main)) setMain("");
  }

  const radio = (value: CompetitorStatus | "", text: string) => (
    <label className="inline-flex min-h-11 cursor-pointer items-center gap-3">
      <input
        type="radio"
        name="competitor_status"
        value={value}
        checked={status === value}
        onChange={() => choose(value)}
        className="h-5 w-5 accent-navy"
      />
      {text}
    </label>
  );

  return (
    <Card>
      <SectionTitle>{m.title}</SectionTitle>
      <fieldset aria-describedby={error ? "competitor_status-error" : undefined}>
        <legend className="mb-2 font-semibold">{m.question}</legend>
        <div className="flex flex-col">
          {radio("", m.status.notFilled)}
          {radio("unknown", m.status.unknown)}
          {radio("sole_supplier", m.status.sole_supplier)}
          {radio("known", m.status.known)}
        </div>
        <div className="ml-8 flex flex-col gap-1 border-l-2 border-line pl-4" data-testid="competitor-choices">
          {shown.length === 0 && <p className="text-sm text-ink-muted">{m.noneOnList}</p>}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3">
            {shown.map((c) => (
              <Checkbox
                key={c.id}
                id={`competitor_${c.id}`}
                name="competitor_ids"
                value={c.id}
                label={label(c)}
                checked={ids.includes(c.id)}
                onChange={(ev) => toggle(c.id, ev.target.checked)}
              />
            ))}
            <Checkbox
              id="own_production"
              name="own_production"
              label={m.ownProduction}
              checked={own}
              onChange={(ev) => {
                setOwn(ev.target.checked);
                if (ev.target.checked) setStatus("known");
              }}
            />
          </div>
          <Field id="main_competitor_id" label={m.mainLabel} className="mt-2 max-w-sm">
            <Select
              id="main_competitor_id"
              value={chosen.some((c) => c.id === main) ? main : ""}
              onChange={(ev) => setMain(ev.target.value)}
              placeholder={m.mainNone}
              options={chosen.map((c) => ({ value: c.id, label: label(c) }))}
              disabled={chosen.length === 0}
            />
          </Field>
        </div>
        {error && (
          <p id="competitor_status-error" className="mt-2 text-sm font-semibold text-overdue">
            {error}
          </p>
        )}
      </fieldset>
      <Field id="current_suppliers" label={m.noteLabel} hint={m.noteHint} error={noteError} className="mt-4">
        <Textarea id="current_suppliers" rows={3} defaultValue={initial.note} error={noteError} hint={m.noteHint} />
      </Field>
    </Card>
  );
}
