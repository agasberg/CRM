"use client";
import { useActionState } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card, SectionTitle } from "@/components/ui/Card";
import { Field, Input, Select, Textarea } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import {
  countryLabel,
  customerClassLabel,
  industryLabel,
  leadSourceLabel,
  organizationStatusLabel,
  toOptions,
} from "@/i18n/da";
import type { FormState } from "@/app/(app)/kunder/actions";

type Props = {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  initial: Record<string, string>;
  users: { id: string; full_name: string }[];
  markets: string[];
  cancelHref: string;
  submitLabel: string;
};

/** Create / edit form for the customer card. Only 4 fields are required. */
export function OrganizationForm({ action, initial, users, markets, cancelHref, submitLabel }: Props) {
  const [state, formAction, pending] = useActionState(action, {});
  const v = state.values ?? initial;
  const e = state.errors ?? {};

  const text = (id: string, label: string, props: Partial<React.ComponentProps<typeof Input>> = {}) => (
    <Field id={id} label={label} error={e[id]} hint={props.hint}>
      <Input id={id} defaultValue={v[id] ?? ""} error={e[id]} hint={props.hint} {...props} />
    </Field>
  );

  return (
    <form action={formAction} className="flex flex-col gap-6" noValidate>
      {state.message && <Notice kind="error">{state.message}</Notice>}
      {Object.keys(e).length > 0 && <Notice kind="error">Ret de markerede felter, og gem igen.</Notice>}

      <Card>
        <SectionTitle>Grundoplysninger</SectionTitle>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field id="name" label="Kundenavn" required error={e.name} className="md:col-span-2">
            <Input id="name" defaultValue={v.name ?? ""} error={e.name} required autoFocus autoComplete="organization" />
          </Field>
          <Field id="status" label="Status" required error={e.status}>
            <Select id="status" defaultValue={v.status ?? "prospect"} error={e.status} options={toOptions(organizationStatusLabel)} />
          </Field>
          <Field id="customer_class" label="Kundeklasse" required error={e.customer_class}
            hint="Styrer besøgsfrekvensen: A hver 3., B hver 6., C hver 12. måned.">
            <Select id="customer_class" defaultValue={v.customer_class ?? "C"} error={e.customer_class}
              hint="Styrer besøgsfrekvensen: A hver 3., B hver 6., C hver 12. måned."
              options={toOptions(customerClassLabel).map((o) => ({ ...o, label: `Klasse ${o.label}` }))} />
          </Field>
          <Field id="account_manager_id" label="Kundeansvarlig" required error={e.account_manager_id}>
            <Select id="account_manager_id" defaultValue={v.account_manager_id ?? ""} error={e.account_manager_id}
              options={users.map((u) => ({ value: u.id, label: u.full_name }))} />
          </Field>
        </div>
      </Card>

      <Card>
        <SectionTitle>Vigtig info og aftaler</SectionTitle>
        <Field id="key_info" label="Vises fremhævet øverst på kundekortet" error={e.key_info}>
          <Textarea id="key_info" rows={5} defaultValue={v.key_info ?? ""} error={e.key_info} />
        </Field>
      </Card>

      <Card>
        <SectionTitle>Identifikation og kontakt</SectionTitle>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {text("cvr", "CVR-nummer", { inputMode: "numeric", hint: "8 cifre" })}
          {text("customer_number", "Internt kundenummer")}
          {text("website", "Website", { inputMode: "url", placeholder: "firma.dk" })}
          {text("main_phone", "Hovedtelefon", { type: "tel", autoComplete: "tel" })}
          {text("general_email", "Generel e-mail", { type: "email" })}
        </div>
      </Card>

      <Card>
        <SectionTitle>Adresse og marked</SectionTitle>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {text("street", "Gade", { autoComplete: "street-address" })}
          {text("postal_code", "Postnr.", { autoComplete: "postal-code", inputMode: "numeric" })}
          {text("city", "By", { autoComplete: "address-level2" })}
          <Field id="country" label="Land" error={e.country}>
            <Select id="country" defaultValue={v.country ?? "DK"} error={e.country} options={toOptions(countryLabel)} />
          </Field>
          <Field id="market" label="Marked / region" error={e.market} hint="Vælg et eksisterende eller skriv et nyt">
            <Input id="market" list="market-options" defaultValue={v.market ?? ""} error={e.market} hint="Vælg et eksisterende eller skriv et nyt" />
            <datalist id="market-options">
              {markets.map((m) => <option key={m} value={m} />)}
            </datalist>
          </Field>
        </div>
      </Card>

      <Card>
        <SectionTitle>Segmentering og salgsviden</SectionTitle>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          <Field id="industry" label="Branche" error={e.industry}>
            <Select id="industry" defaultValue={v.industry ?? ""} placeholder="Ikke valgt" options={toOptions(industryLabel)} />
          </Field>
          <Field id="lead_source" label="Kundekilde" error={e.lead_source}>
            <Select id="lead_source" defaultValue={v.lead_source ?? ""} placeholder="Ikke valgt" options={toOptions(leadSourceLabel)} />
          </Field>
          {text("employee_count", "Antal ansatte", { inputMode: "numeric" })}
          {text("annual_potential_dkk", "Årligt potentiale (kr.)", { inputMode: "decimal", placeholder: "fx 250.000" })}
          {text("customer_since", "Kunde siden", { type: "date" })}
          <Field id="current_suppliers" label="Nuværende leverandør / konkurrenter" error={e.current_suppliers} className="md:col-span-2 xl:col-span-3">
            <Textarea id="current_suppliers" rows={3} defaultValue={v.current_suppliers ?? ""} error={e.current_suppliers} />
          </Field>
        </div>
      </Card>

      <div className="sticky bottom-16 z-10 -mx-4 flex flex-wrap gap-3 border-t border-line bg-cream/95 px-4 py-3 backdrop-blur lg:bottom-0 lg:mx-0 lg:rounded-card lg:border lg:bg-white lg:px-5">
        <Button type="submit" size="lg" disabled={pending}>{pending ? "Gemmer …" : submitLabel}</Button>
        <ButtonLink href={cancelHref} variant="ghost" size="lg">Annullér</ButtonLink>
      </div>
    </form>
  );
}
