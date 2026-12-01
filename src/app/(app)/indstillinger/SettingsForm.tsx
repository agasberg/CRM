"use client";
import { useActionState } from "react";
import { Button } from "@/components/ui/Button";
import { Card, SectionTitle } from "@/components/ui/Card";
import { Field, Input } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { updateSettings, type SettingsState } from "./actions";

type Settings = Record<
  "visit_interval_a_months" | "visit_interval_b_months" | "visit_interval_c_months" | "due_soon_days" | "max_file_size_mb" | "audit_retention_months" | "deleted_retention_days",
  number
>;

export function SettingsForm({ settings }: { settings: Settings }) {
  const [state, action, pending] = useActionState<SettingsState, FormData>(updateSettings, {});
  const e = state.errors ?? {};
  const num = (id: keyof Settings, label: string, hint: string, suffix: string) => (
    <Field id={id} label={label} hint={hint} error={e[id]}>
      <div className="flex items-center gap-2">
        <Input id={id} type="number" inputMode="numeric" defaultValue={settings[id]} error={e[id]} hint={hint} className="max-w-32" />
        <span className="text-ink-muted">{suffix}</span>
      </div>
    </Field>
  );
  return (
    <form action={action} className="flex max-w-3xl flex-col gap-6" noValidate>
      {state.message && <Notice kind={state.ok ? "success" : "error"}>{state.message}</Notice>}
      <Card>
        <SectionTitle>Besøgsfrekvens pr. kundeklasse</SectionTitle>
        <p className="mb-4 text-ink-muted">Næste besøg = seneste fysiske besøg + intervallet for kundens klasse. Ændringer slår igennem med det samme for alle kunder.</p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {num("visit_interval_a_months", "Klasse A", "Standard: 3", "måneder")}
          {num("visit_interval_b_months", "Klasse B", "Standard: 6", "måneder")}
          {num("visit_interval_c_months", "Klasse C", "Standard: 12", "måneder")}
        </div>
        <div className="mt-4">{num("due_soon_days", "Vis som \"Snart\"", "Antal dage før næste besøg, hvor kunden markeres \"Snart\".", "dage")}</div>
      </Card>
      <Card>
        <SectionTitle>Filer og opbevaring</SectionTitle>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {num("max_file_size_mb", "Maks. filstørrelse", "Højst 50 MB.", "MB")}
          {num("audit_retention_months", "Ændringslog gemmes i", "Ældre poster i ændringsloggen slettes automatisk (fra fase 6).", "måneder")}
          {num("deleted_retention_days", "Papirkurven tømmes efter", "Slettede poster fjernes endeligt efter dette antal dage (fra fase 6).", "dage")}
        </div>
      </Card>
      <div><Button type="submit" size="lg" disabled={pending}>{pending ? "Gemmer …" : "Gem indstillinger"}</Button></div>
    </form>
  );
}
