"use client";
import { useState, useTransition, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { cn } from "@/components/ui/cn";
import { salesOutcomeLabel, salesStageLabel } from "@/i18n/da";
import { formatNumber, toDanishIsoDate } from "@/lib/format";
import { CURRENCIES, type FieldErrors } from "@/domain/organizations/schema";
import type { SalesOutcome, SalesStage } from "@/domain/sales/schema";
import { moveSalesCase, saveSalesCase } from "@/app/(app)/pipeline/actions";
import type { SalesCaseRow } from "@/lib/data/sales";

type Option = { id: string; name: string };
type CustomerOption = Option & { currency?: string | null };

const currencyUnit = (c: string | null | undefined) => (!c || c === "DKK" ? "kr." : c);

/** Big choice buttons (radio group) used for stage and outcome. */
function Choice<T extends string>({ name, legend, value, options, onChange, error }: {
  name: string; legend: string; value: T | null; options: [T, string][]; onChange: (v: T) => void; error?: string;
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map(([v, label]) => (
          <label key={v} className={cn(
            "flex min-h-11 cursor-pointer items-center rounded-control border px-4 font-semibold has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-navy",
            value === v ? "border-navy bg-navy text-on-navy" : "border-line bg-white text-navy hover:bg-navy-tint",
          )}>
            <input type="radio" name={`${name}_choice`} value={v} checked={value === v} onChange={() => onChange(v)} className="sr-only" />
            {label}
          </label>
        ))}
      </div>
      {error && <p className="mt-1 text-sm font-semibold text-overdue" role="alert">{error}</p>}
    </fieldset>
  );
}

/** The fields a stage/outcome needs. Shared by the full form and the move dialog. */
function StageFields({ stage, outcome, setOutcome, e, c, currency }: {
  stage: SalesStage; outcome: SalesOutcome | null; setOutcome: (o: SalesOutcome) => void; e: FieldErrors; c: Partial<SalesCaseRow>; currency: string;
}) {
  const unit = currencyUnit(currency);
  const today = toDanishIsoDate();
  const num = (v: number | null | undefined) => (v === null || v === undefined ? "" : formatNumber(v));
  return (
    <>
      {stage !== "closed" && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field id="amount" label={stage === "opportunity" ? `Beløb (${unit})` : `Beløb (${unit}, valgfrit)`} required={stage === "opportunity"} error={e.amount}>
            <Input id="amount" inputMode="decimal" defaultValue={num(c.amount)} error={e.amount} placeholder="fx 250.000" />
          </Field>
          <Field id="quote_date" label="Dato for tilbud" required={stage === "opportunity"} error={e.quote_date}>
            <Input id="quote_date" type="date" defaultValue={c.quote_date ?? (stage === "opportunity" ? today : "")} error={e.quote_date} />
          </Field>
          <Field id="expected_close_date" label="Forventet lukkedato" required={stage === "opportunity"} error={e.expected_close_date}>
            <Input id="expected_close_date" type="date" defaultValue={c.expected_close_date ?? ""} error={e.expected_close_date} />
          </Field>
        </div>
      )}
      {stage === "closed" && (
        <>
          <Choice name="outcome" legend="Udfald" value={outcome} error={e.outcome}
            options={[["won", salesOutcomeLabel.won], ["lost", salesOutcomeLabel.lost], ["cancelled", salesOutcomeLabel.cancelled]]}
            onChange={setOutcome} />
          {outcome && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field id="closed_on" label="Afslutningsdato" required error={e.closed_on}>
                <Input id="closed_on" type="date" defaultValue={c.closed_on ?? today} error={e.closed_on} />
              </Field>
              {outcome === "won" && (
                <Field id="final_amount" label={`Endeligt beløb (${unit})`} required error={e.final_amount}>
                  <Input id="final_amount" inputMode="decimal" defaultValue={num(c.final_amount ?? c.amount)} error={e.final_amount} />
                </Field>
              )}
              {outcome !== "won" && (
                <Field id="outcome_reason" label="Årsag" required error={e.outcome_reason} className="sm:col-span-2"
                  hint={outcome === "lost" ? "Fx valgte en konkurrent, eller kunden sagde nej" : "Fx projektet blev droppet"}>
                  <Textarea id="outcome_reason" rows={2} defaultValue={c.outcome_reason ?? ""} error={e.outcome_reason}
                    hint={outcome === "lost" ? "Fx valgte en konkurrent, eller kunden sagde nej" : "Fx projektet blev droppet"} />
                </Field>
              )}
            </div>
          )}
        </>
      )}
    </>
  );
}

/** Create or edit a sales case. */
export function SalesCaseDialog({
  existing, organizationId, defaultCurrency, customers, contacts, users, currentUserId, onClose, onSaved,
}: {
  existing: SalesCaseRow | null;
  organizationId?: string; // fixed when opened from the customer card
  defaultCurrency?: string | null; // the customer's potential currency
  customers?: CustomerOption[]; // choose customer when opened from the pipeline
  contacts?: Option[];
  users: Option[];
  currentUserId: string;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [stage, setStage] = useState<SalesStage>(existing?.stage ?? "lead");
  const [outcome, setOutcome] = useState<SalesOutcome | null>(existing?.outcome ?? null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const c: Partial<SalesCaseRow> = existing ?? {};
  const [currency, setCurrency] = useState<string>(existing?.currency ?? defaultCurrency ?? "DKK");
  // A new case follows the chosen customer's currency until the user picks one.
  const [currencyTouched, setCurrencyTouched] = useState(Boolean(existing));

  function submit(ev: FormEvent<HTMLFormElement>) {
    // onSubmit (not action=) so the form keeps what was typed when validation fails.
    ev.preventDefault();
    const fd = new FormData(ev.currentTarget);
    fd.set("stage", stage);
    if (outcome) fd.set("outcome", outcome);
    start(async () => {
      const res = await saveSalesCase(existing?.id ?? null, fd);
      if (!res.ok) {
        setErrors(res.errors ?? {});
        setMessage(res.message ?? null);
        return;
      }
      onSaved(res.message ?? "Gemt.");
    });
  }

  return (
    <Dialog open onClose={onClose} title={existing ? "Rediger salgssag" : "Ny salgssag"} wide>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        {message && <Notice kind="error">{message}</Notice>}
        <Field id="title" label="Titel" required error={errors.title}>
          <Input id="title" defaultValue={c.title ?? ""} error={errors.title} autoFocus placeholder="fx Rammeaftale 2027" />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {organizationId ? (
            <input type="hidden" name="organization_id" value={organizationId} />
          ) : (
            <Field id="organization_id" label="Kunde" required error={errors.organization_id}>
              <Select id="organization_id" defaultValue={c.organization_id ?? ""} placeholder="Vælg kunde" error={errors.organization_id}
                options={(customers ?? []).map((o) => ({ value: o.id, label: o.name }))}
                onChange={(ev) => {
                  const cur = customers?.find((o) => o.id === ev.currentTarget.value)?.currency;
                  if (!currencyTouched && cur) setCurrency(cur);
                }} />
            </Field>
          )}
          {contacts && contacts.length > 0 && (
            <Field id="contact_id" label="Kontaktperson (valgfri)">
              <Select id="contact_id" defaultValue={c.contact_id ?? ""} placeholder="Ingen" options={contacts.map((o) => ({ value: o.id, label: o.name }))} />
            </Field>
          )}
          <Field id="owner_id" label="Ejer" required error={errors.owner_id}>
            <Select id="owner_id" defaultValue={c.owner_id ?? currentUserId} options={users.map((u) => ({ value: u.id, label: u.name }))} />
          </Field>
          <Field id="currency" label="Valuta" error={errors.currency}>
            <Select id="currency" value={currency} error={errors.currency}
              onChange={(ev) => { setCurrency(ev.currentTarget.value); setCurrencyTouched(true); }}
              options={CURRENCIES.map((x) => ({ value: x, label: x === "DKK" ? "DKK (kr.)" : x }))} />
          </Field>
        </div>
        <Choice name="stage" legend="Fase" value={stage} error={errors.stage}
          options={[["lead", salesStageLabel.lead], ["opportunity", salesStageLabel.opportunity], ["closed", salesStageLabel.closed]]}
          onChange={(v) => { setStage(v); setErrors({}); }} />
        <p className="-mt-2 text-sm text-ink-muted">
          {stage === "lead" && "Lead: ukonkret dialog. Beløb er ikke påkrævet."}
          {stage === "opportunity" && "Salgsmulighed: der er givet et konkret tilbud."}
          {stage === "closed" && "Afsluttet: vælg udfald."}
        </p>
        <StageFields stage={stage} outcome={outcome} setOutcome={setOutcome} e={errors} c={c} currency={currency} />
        <Field id="notes" label="Noter" error={errors.notes}>
          <Textarea id="notes" rows={3} defaultValue={c.notes ?? ""} />
        </Field>
        <div className="flex gap-2">
          <Button type="submit" size="lg" disabled={pending}>{pending ? "Gemmer …" : "Gem"}</Button>
          <Button variant="ghost" size="lg" onClick={onClose}>Annullér</Button>
        </div>
      </form>
    </Dialog>
  );
}

/** Asks only for what a move needs (e.g. amount and dates for Salgsmulighed). */
export function MoveDialog({ sale, target, onClose, onMoved }: {
  sale: SalesCaseRow; target: SalesStage; onClose: () => void; onMoved: (message: string) => void;
}) {
  const [outcome, setOutcome] = useState<SalesOutcome | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function submit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const fd = new FormData(ev.currentTarget);
    fd.set("stage", target);
    if (outcome) fd.set("outcome", outcome);
    start(async () => {
      const res = await moveSalesCase(sale.id, fd);
      if (!res.ok) {
        setErrors(res.errors ?? {});
        setMessage(res.message ?? null);
        return;
      }
      onMoved(res.message ?? "Flyttet.");
    });
  }

  const title = target === "closed" ? `Afslut "${sale.title}"` : `Flyt "${sale.title}" til ${salesStageLabel[target]}`;
  return (
    <Dialog open onClose={onClose} title={title}>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        {message && <Notice kind="error">{message}</Notice>}
        {target === "opportunity" && <p>En salgsmulighed kræver et konkret tilbud: beløb, dato for tilbud og forventet lukkedato.</p>}
        {target === "lead" && <p>Sagen flyttes tilbage til Lead. Beløb og datoer bevares.</p>}
        <StageFields stage={target} outcome={outcome} setOutcome={setOutcome} e={errors} c={sale} currency={sale.currency} />
        <div className="flex gap-2">
          <Button type="submit" size="lg" disabled={pending || (target === "closed" && !outcome)}>
            {pending ? "Gemmer …" : target === "closed" ? "Afslut sag" : "Flyt"}
          </Button>
          <Button variant="ghost" size="lg" onClick={onClose}>Annullér</Button>
        </div>
      </form>
    </Dialog>
  );
}
