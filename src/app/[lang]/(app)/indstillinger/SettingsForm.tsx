"use client";
import { useActionState } from "react";
import { Button } from "@/components/ui/Button";
import { Card, SectionTitle } from "@/components/ui/Card";
import { Field, Input } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { useMessages } from "@/i18n/client";
import { updateSettings, type SettingsState } from "./actions";

type Settings = Record<
  "visit_interval_a_months" | "visit_interval_b_months" | "visit_interval_c_months" | "due_soon_days" | "max_file_size_mb" | "audit_retention_months" | "deleted_retention_days",
  number
>;

export function SettingsForm({ settings }: { settings: Settings }) {
  const [state, action, pending] = useActionState<SettingsState, FormData>(updateSettings, {});
  const e = state.errors ?? {};
  const m = useMessages();
  const t = m.settings;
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
        <SectionTitle>{t.visitTitle}</SectionTitle>
        <p className="mb-4 text-ink-muted">{t.visitNote}</p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {num("visit_interval_a_months", t.classLabel("A"), t.standard(3), t.months)}
          {num("visit_interval_b_months", t.classLabel("B"), t.standard(6), t.months)}
          {num("visit_interval_c_months", t.classLabel("C"), t.standard(12), t.months)}
        </div>
        <div className="mt-4">{num("due_soon_days", t.dueSoon, t.dueSoonHint, t.days)}</div>
      </Card>
      <Card>
        <SectionTitle>{t.filesTitle}</SectionTitle>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {num("max_file_size_mb", t.maxFile, t.maxFileHint, "MB")}
          {num("audit_retention_months", t.auditRetention, t.auditRetentionHint, t.months)}
          {num("deleted_retention_days", t.trashRetention, t.trashRetentionHint, t.days)}
        </div>
      </Card>
      <div><Button type="submit" size="lg" disabled={pending}>{pending ? m.common.saving : t.submit}</Button></div>
    </form>
  );
}
