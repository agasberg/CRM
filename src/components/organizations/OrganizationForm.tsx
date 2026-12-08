"use client";
import { useActionState, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card, SectionTitle } from "@/components/ui/Card";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import {
  countryLabel,
  currencyLabel,
  customerClassLabel,
  industryLabel,
  leadSourceLabel,
  organizationStatusLabel,
  toOptions,
  visitExemptionReasonLabel,
  visitPolicyLabel,
  woodSpeciesLabel,
} from "@/i18n/da";
import type { FormState } from "@/app/(app)/kunder/actions";

type Values = Record<string, string | string[]>;

type Props = {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  initial: Values;
  users: { id: string; full_name: string }[];
  markets: string[];
  /** Customers that can be chosen as parent company (koncern). */
  parents: { id: string; name: string }[];
  cancelHref: string;
  submitLabel: string;
};

const currencyOptions = toOptions(currencyLabel);

/** Create / edit form for the customer card. Only 4 fields are required. */
export function OrganizationForm({ action, initial, users, markets, parents, cancelHref, submitLabel }: Props) {
  const [state, formAction, pending] = useActionState(action, {});
  const v = state.values ?? initial;
  const e = state.errors ?? {};
  const str = (id: string, fallback = "") => {
    const value = v[id];
    return Array.isArray(value) ? (value[0] ?? fallback) : (value ?? fallback);
  };
  const [policy, setPolicy] = useState(str("visit_policy", "follow_class"));
  const list = (id: string) => {
    const value = v[id];
    return Array.isArray(value) ? value : value ? [value] : [];
  };

  const text = (id: string, label: string, props: Partial<React.ComponentProps<typeof Input>> = {}) => (
    <Field id={id} label={label} error={e[id]} hint={props.hint}>
      <Input id={id} defaultValue={str(id)} error={e[id]} hint={props.hint} {...props} />
    </Field>
  );

  /** Amount + currency side by side. */
  const money = (id: string, currencyId: string, label: string, placeholder?: string) => (
    <Field id={id} label={label} error={e[id] ?? e[currencyId]}>
      <div className="flex gap-2">
        <Input id={id} defaultValue={str(id)} error={e[id]} inputMode="decimal" placeholder={placeholder} className="min-w-0 flex-1" />
        <label htmlFor={currencyId} className="sr-only">Valuta for {label.toLowerCase()}</label>
        <Select id={currencyId} defaultValue={str(currencyId, "DKK")} options={currencyOptions} className="w-24 shrink-0" />
      </div>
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
            <Input id="name" defaultValue={str("name")} error={e.name} required autoFocus autoComplete="organization" />
          </Field>
          <Field id="status" label="Status" required error={e.status}>
            <Select id="status" defaultValue={str("status", "prospect")} error={e.status} options={toOptions(organizationStatusLabel)} />
          </Field>
          <Field id="customer_class" label="Kundeklasse" required error={e.customer_class}
            hint="Styrer besøgsfrekvensen: A hver 3., B hver 6., C hver 12. måned.">
            <Select id="customer_class" defaultValue={str("customer_class", "C")} error={e.customer_class}
              hint="Styrer besøgsfrekvensen: A hver 3., B hver 6., C hver 12. måned."
              options={toOptions(customerClassLabel).map((o) => ({ ...o, label: `Klasse ${o.label}` }))} />
          </Field>
          <Field id="account_manager_id" label="Kundeansvarlig" required error={e.account_manager_id}>
            <Select id="account_manager_id" defaultValue={str("account_manager_id")} error={e.account_manager_id}
              options={users.map((u) => ({ value: u.id, label: u.full_name }))} />
          </Field>
        </div>
      </Card>

      <Card>
        <SectionTitle>Besøgsfrekvens</SectionTitle>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field id="visit_policy" label="Faste besøg" error={e.visit_policy}
            hint="Vælg 'Ingen faste besøg', hvis kunden ikke skal besøges efter klassens interval. Besøg kan stadig planlægges.">
            <Select id="visit_policy" key={str("visit_policy", "follow_class")} defaultValue={str("visit_policy", "follow_class")}
              // Uncontrolled on purpose: after a validation error React resets the form to defaultValue,
              // which then matches what the user chose (state.values).
              onChange={(ev) => setPolicy(ev.target.value)} options={toOptions(visitPolicyLabel)}
              hint="Vælg 'Ingen faste besøg', hvis kunden ikke skal besøges efter klassens interval. Besøg kan stadig planlægges." />
          </Field>
          {policy === "none" && (
            <>
              <Field id="visit_exemption_reason" label="Årsag" required error={e.visit_exemption_reason}>
                <Select id="visit_exemption_reason" defaultValue={str("visit_exemption_reason")} placeholder="Vælg årsag"
                  error={e.visit_exemption_reason} options={toOptions(visitExemptionReasonLabel)} />
              </Field>
              <Field id="visit_exemption_note" label="Uddybning (valgfrit)" error={e.visit_exemption_note}>
                <Input id="visit_exemption_note" defaultValue={str("visit_exemption_note")} error={e.visit_exemption_note} />
              </Field>
              <Field id="visit_review_on" label="Genovervej den (valgfrit)" error={e.visit_review_on}
                hint="På datoen dukker kunden op på forsiden, så beslutningen ikke bliver glemt.">
                <Input id="visit_review_on" type="date" defaultValue={str("visit_review_on")} error={e.visit_review_on}
                  hint="På datoen dukker kunden op på forsiden, så beslutningen ikke bliver glemt." />
              </Field>
            </>
          )}
        </div>
      </Card>

      <Card>
        <SectionTitle>Vigtig info og aftaler</SectionTitle>
        <Field id="key_info" label="Vises fremhævet øverst på kundekortet" error={e.key_info}>
          <Textarea id="key_info" rows={5} defaultValue={str("key_info")} error={e.key_info} />
        </Field>
      </Card>

      <Card>
        <SectionTitle>Identifikation og kontakt</SectionTitle>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {text("registration_number", "CVR / reg.nr.", { hint: "Danske kunder: 8 cifre. Udenlandske: fx KvK eller KBO-nummer." })}
          {text("customer_number", "Internt kundenummer")}
          {text("bc_customer_no", "BC-kundenummer", { hint: "Kundens nummer i Business Central. Så opdateres salgstallene automatisk hver nat.", autoComplete: "off" })}
          <Field id="parent_organization_id" label="Moderselskab (koncern)" error={e.parent_organization_id}
            hint="Vælg, hvis kunden er datterselskab i en koncern.">
            <Select id="parent_organization_id" defaultValue={str("parent_organization_id")} placeholder="Ingen – selvstændig kunde"
              error={e.parent_organization_id} hint="Vælg, hvis kunden er datterselskab i en koncern."
              options={parents.map((p) => ({ value: p.id, label: p.name }))} />
          </Field>
          {text("website", "Website", { inputMode: "url", placeholder: "firma.dk" })}
          {text("main_phone", "Hovedtelefon", { type: "tel", autoComplete: "tel" })}
          {text("general_email", "Generel e-mail", { type: "email" })}
        </div>
      </Card>

      <Card>
        <SectionTitle>Adresse og marked</SectionTitle>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {text("street", "Gade", { autoComplete: "street-address" })}
          {text("postal_code", "Postnr.", { autoComplete: "postal-code" })}
          {text("city", "By", { autoComplete: "address-level2" })}
          <Field id="country" label="Land" error={e.country}>
            <Select id="country" defaultValue={str("country", "DK")} error={e.country} options={toOptions(countryLabel)} />
          </Field>
          <Field id="market" label="Marked / region" error={e.market} hint="Vælg et eksisterende eller skriv et nyt">
            <Input id="market" list="market-options" defaultValue={str("market")} error={e.market} hint="Vælg et eksisterende eller skriv et nyt" />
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
            <Select id="industry" defaultValue={str("industry")} placeholder="Ikke valgt" options={toOptions(industryLabel)} />
          </Field>
          <Field id="lead_source" label="Kundekilde" error={e.lead_source}>
            <Select id="lead_source" defaultValue={str("lead_source")} placeholder="Ikke valgt" options={toOptions(leadSourceLabel)} />
          </Field>
          <fieldset className="flex flex-col gap-1">
            <legend className="text-sm font-semibold">Træsorter</legend>
            <div className="flex flex-wrap gap-x-6">
              {toOptions(woodSpeciesLabel).map((o) => (
                <Checkbox key={o.value} id={`wood_species_${o.value}`} name="wood_species" value={o.value} label={o.label}
                  defaultChecked={list("wood_species").includes(o.value)} />
              ))}
            </div>
            {e.wood_species && <p className="text-sm font-semibold text-overdue">{e.wood_species}</p>}
          </fieldset>
          {money("annual_potential_amount", "annual_potential_currency", "Årligt potentiale", "fx 250.000")}
          {text("annual_potential_m3", "Årligt potentiale i m³", { inputMode: "decimal", placeholder: "fx 1.500" })}
          {money("customer_turnover_amount", "customer_turnover_currency", "Kundens omsætning", "fx 25.000.000")}
          {text("employee_count", "Antal ansatte", { inputMode: "numeric" })}
          {text("customer_since", "Kunde siden", { type: "date" })}
          <Field id="current_suppliers" label="Egen produktion / nuværende leverandører" error={e.current_suppliers} className="md:col-span-2 xl:col-span-3">
            <Textarea id="current_suppliers" rows={3} defaultValue={str("current_suppliers")} error={e.current_suppliers} />
          </Field>
        </div>
      </Card>

      <Card>
        <SectionTitle>Vores salg til kunden</SectionTitle>
        <p className="mb-4 text-ink-muted">
          Rullende tal. Har kunden et BC-kundenummer, hentes tallene automatisk fra Business Central hver nat og overskriver det, der står her.
        </p>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {text("sales_12m_amount", "Seneste 12 måneder", { inputMode: "decimal" })}
          {text("sales_24m_amount", "Seneste 24 måneder", { inputMode: "decimal" })}
          {text("sales_36m_amount", "Seneste 36 måneder", { inputMode: "decimal" })}
          {text("sales_12m_volume_m3", "Købt m³, seneste 12 måneder", { inputMode: "decimal", placeholder: "fx 850" })}
          <Field id="sales_currency" label="Valuta" error={e.sales_currency}>
            <Select id="sales_currency" defaultValue={str("sales_currency", "DKK")} options={currencyOptions} />
          </Field>
          {text("sales_as_of", "Opdateret pr.", { type: "date" })}
        </div>
      </Card>

      <div className="sticky bottom-16 z-10 -mx-4 flex flex-wrap gap-3 border-t border-line bg-cream/95 px-4 py-3 backdrop-blur lg:bottom-0 lg:mx-0 lg:rounded-card lg:border lg:bg-white lg:px-5">
        <Button type="submit" size="lg" disabled={pending}>{pending ? "Gemmer …" : submitLabel}</Button>
        <ButtonLink href={cancelHref} variant="ghost" size="lg">Annullér</ButtonLink>
      </div>
    </form>
  );
}
