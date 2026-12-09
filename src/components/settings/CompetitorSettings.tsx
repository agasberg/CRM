"use client";
import { Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, SectionTitle } from "@/components/ui/Card";
import { ConfirmButton } from "@/components/ui/ConfirmButton";
import { Field, Input } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { useFormat, useMessages } from "@/i18n/client";
import {
  addCompetitor,
  deleteCompetitor,
  renameCompetitor,
  setCompetitorActive,
  type CompetitorResult,
} from "@/app/[lang]/(app)/indstillinger/actions";

type Row = { id: string; name: string; is_active: boolean; customer_count: number };

/** Indstillinger → Konkurrenter: the list sales people choose from on the customer card. */
export function CompetitorSettings({ competitors }: { competitors: Row[] }) {
  const t = useMessages().competitors.settings;
  const [added, addAction, adding] = useActionState<CompetitorResult, FormData>(addCompetitor, {});

  return (
    <Card className="mt-6">
      <SectionTitle id="konkurrenter">{t.title}</SectionTitle>
      <p className="mb-4 max-w-prose text-ink-muted">{t.intro}</p>

      {competitors.length === 0 ? (
        <p className="mb-4 text-ink-muted">{t.empty}</p>
      ) : (
        <ul className="mb-6 flex flex-col divide-y divide-line border-y border-line" aria-label={t.caption}>
          {competitors.map((c) => (
            <CompetitorRow key={`${c.id}-${c.name}`} competitor={c} />
          ))}
        </ul>
      )}

      <form action={addAction} className="flex flex-wrap items-end gap-3">
        <Field id="new-competitor" label={t.newLabel} error={added.error} className="min-w-64 flex-1">
          <Input id="new-competitor" name="name" maxLength={100} autoComplete="off" error={added.error} key={added.message} />
        </Field>
        <Button type="submit" variant="secondary" icon={<Plus size={18} aria-hidden />} disabled={adding}>
          {t.add}
        </Button>
      </form>
      <div aria-live="polite">{added.ok && added.message && <Notice kind="success" className="mt-3">{added.message}</Notice>}</div>
    </Card>
  );
}

function CompetitorRow({ competitor: c }: { competitor: Row }) {
  const m = useMessages();
  const t = m.competitors.settings;
  const f = useFormat();
  const [state, renameAction, renaming] = useActionState<CompetitorResult, FormData>(renameCompetitor.bind(null, c.id), {});
  const [pending, start] = useTransition();
  const [toggleError, setToggleError] = useState<string | null>(null);
  const inputId = `competitor-${c.id}`;

  return (
    <li className="flex flex-wrap items-center gap-x-6 gap-y-2 py-3" data-testid="competitor-row">
      <form action={renameAction} className="flex min-w-0 flex-1 basis-72 flex-wrap items-center gap-2">
        <label htmlFor={inputId} className="sr-only">{t.rename(c.name)}</label>
        <Input id={inputId} name="name" defaultValue={c.name} maxLength={100} className="min-w-0 flex-1 sm:max-w-xs" error={state.error} />
        <Button type="submit" variant="ghost" disabled={renaming}>{t.save}</Button>
        {!c.is_active && <Badge tone="neutral">{t.inactive}</Badge>}
      </form>
      <div className="flex flex-wrap items-center gap-3">
        {c.customer_count > 0 ? (
          <Link href={`/kunder?konkurrent=${c.id}`} className="text-sm text-navy underline" aria-label={t.showCustomers(c.name)}>
            {t.customers(f.number(c.customer_count), c.customer_count === 1)}
          </Link>
        ) : (
          <span className="text-sm text-ink-muted">{t.customers(f.number(0), false)}</span>
        )}
        <Button
          variant="ghost"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await setCompetitorActive(c.id, !c.is_active);
              setToggleError(r.error ?? null);
            })
          }
        >
          {c.is_active ? t.deactivate : t.activate}
        </Button>
        {c.customer_count === 0 && (
          <ConfirmButton
            label={t.delete}
            icon={<Trash2 size={16} aria-hidden />}
            title={t.deleteTitle(c.name)}
            body={<p>{t.deleteText}</p>}
            confirmLabel={t.delete}
            onConfirm={() => deleteCompetitor(c.id)}
          />
        )}
      </div>
      <div aria-live="polite" className="basis-full">
        {state.error && <p className="text-sm font-semibold text-overdue">{state.error}</p>}
        {state.ok && <p className="text-sm text-ok">{state.message}</p>}
        {toggleError && <p className="text-sm font-semibold text-overdue">{toggleError}</p>}
      </div>
    </li>
  );
}
