"use client";
import { useActionState, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card, SectionTitle } from "@/components/ui/Card";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { useFormat, useMessages } from "@/i18n/client";
import { toOptions } from "@/i18n/messages";
import { CURRENCIES } from "@/domain/organizations/schema";
import { CompetitorFields } from "./CompetitorFields";
import type { FormState } from "@/app/[lang]/(app)/kunder/actions";

type Values = Record<string, string | string[]>;

type Props = {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  initial: Values;
  users: { id: string; full_name: string }[];
  markets: string[];
  /** Customers that can be chosen as parent company (koncern). */
  parents: { id: string; name: string }[];
  /** The competitor list (Indstillinger → Konkurrenter). */
  competitors: { id: string; name: string; is_active: boolean }[];
  cancelHref: string;
  submitLabel: string;
};

const currencyOptions = CURRENCIES.map((c) => ({ value: c, label: c }));

/** Create / edit form for the customer card. Only 4 fields are required. */
export function OrganizationForm({ action, initial, users, markets, parents, competitors, cancelHref, submitLabel }: Props) {
  const messages = useMessages();
  const l = messages.labels;
  const t = messages.card.form;
  const f = messages.card.fields;
  const { number } = useFormat();
  const eg = (n: number) => t.eg(number(n));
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
        <label htmlFor={currencyId} className="sr-only">{t.currencyFor(label)}</label>
        <Select id={currencyId} defaultValue={str(currencyId, "DKK")} options={currencyOptions} className="w-24! shrink-0" />
      </div>
    </Field>
  );

  return (
    <form action={formAction} className="flex flex-col gap-6" noValidate>
      {state.message && <Notice kind="error">{state.message}</Notice>}
      {Object.keys(e).length > 0 && <Notice kind="error">{t.fixErrors}</Notice>}

      <Card>
        <SectionTitle>{t.basics}</SectionTitle>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field id="name" label={f.name} required error={e.name} className="md:col-span-2">
            <Input id="name" defaultValue={str("name")} error={e.name} required autoFocus autoComplete="organization" />
          </Field>
          <Field id="status" label={f.status} required error={e.status}>
            <Select id="status" defaultValue={str("status", "prospect")} error={e.status} options={toOptions(l.organizationStatus)} />
          </Field>
          <Field id="customer_class" label={f.customerClass} required error={e.customer_class}
            hint={t.classHint}>
            <Select id="customer_class" defaultValue={str("customer_class", "C")} error={e.customer_class}
              hint={t.classHint}
              options={toOptions(l.customerClass).map((o) => ({ ...o, label: t.classOption(o.label) }))} />
          </Field>
          <Field id="account_manager_id" label={f.manager} required error={e.account_manager_id}>
            <Select id="account_manager_id" defaultValue={str("account_manager_id")} error={e.account_manager_id}
              options={users.map((u) => ({ value: u.id, label: u.full_name }))} />
          </Field>
        </div>
      </Card>

      <Card>
        <SectionTitle>{t.visits}</SectionTitle>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field id="visit_policy" label={f.visitPolicy} error={e.visit_policy}
            hint={t.policyHint}>
            <Select id="visit_policy" key={str("visit_policy", "follow_class")} defaultValue={str("visit_policy", "follow_class")}
              // Uncontrolled on purpose: after a validation error React resets the form to defaultValue,
              // which then matches what the user chose (state.values).
              onChange={(ev) => setPolicy(ev.target.value)} options={toOptions(l.visitPolicy)}
              hint={t.policyHint} />
          </Field>
          {policy === "none" && (
            <>
              <Field id="visit_exemption_reason" label={f.exemptionReason} required error={e.visit_exemption_reason}>
                <Select id="visit_exemption_reason" defaultValue={str("visit_exemption_reason")} placeholder={t.chooseReason}
                  error={e.visit_exemption_reason} options={toOptions(l.visitExemptionReason)} />
              </Field>
              <Field id="visit_exemption_note" label={f.exemptionNote} error={e.visit_exemption_note}>
                <Input id="visit_exemption_note" defaultValue={str("visit_exemption_note")} error={e.visit_exemption_note} />
              </Field>
              <Field id="visit_review_on" label={f.reviewOn} error={e.visit_review_on}
                hint={t.reviewHint}>
                <Input id="visit_review_on" type="date" defaultValue={str("visit_review_on")} error={e.visit_review_on}
                  hint={t.reviewHint} />
              </Field>
            </>
          )}
        </div>
      </Card>

      <Card>
        <SectionTitle>{t.keyInfo}</SectionTitle>
        <Field id="key_info" label={f.keyInfoLabel} error={e.key_info}>
          <Textarea id="key_info" rows={5} defaultValue={str("key_info")} error={e.key_info} />
        </Field>
      </Card>

      <Card>
        <SectionTitle>{t.identification}</SectionTitle>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {text("registration_number", f.registration, { hint: t.registrationHint })}
          {text("customer_number", f.customerNumber)}
          {text("bc_customer_no", f.bcNo, { hint: t.bcHint, autoComplete: "off" })}
          <Field id="parent_organization_id" label={f.parentGroup} error={e.parent_organization_id}
            hint={t.parentHint}>
            <Select id="parent_organization_id" defaultValue={str("parent_organization_id")} placeholder={t.noParent}
              error={e.parent_organization_id} hint={t.parentHint}
              options={parents.map((p) => ({ value: p.id, label: p.name }))} />
          </Field>
          {text("website", f.website, { inputMode: "url", placeholder: t.websitePlaceholder })}
          {text("main_phone", f.mainPhone, { type: "tel", autoComplete: "tel" })}
          {text("general_email", f.generalEmail, { type: "email" })}
        </div>
      </Card>

      <Card>
        <SectionTitle>{t.addressMarket}</SectionTitle>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {text("street", f.street, { autoComplete: "street-address" })}
          {text("postal_code", f.postalCode, { autoComplete: "postal-code" })}
          {text("city", f.city, { autoComplete: "address-level2" })}
          <Field id="country" label={f.country} error={e.country}>
            <Select id="country" defaultValue={str("country", "DK")} error={e.country} options={toOptions(l.country)} />
          </Field>
          <Field id="market" label={f.market} error={e.market} hint={t.marketHint}>
            <Input id="market" list="market-options" defaultValue={str("market")} error={e.market} hint={t.marketHint} />
            <datalist id="market-options">
              {markets.map((m) => <option key={m} value={m} />)}
            </datalist>
          </Field>
        </div>
      </Card>

      <Card>
        <SectionTitle>{t.segmentation}</SectionTitle>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          <Field id="industry" label={f.industry} error={e.industry}>
            <Select id="industry" defaultValue={str("industry")} placeholder={t.notChosen} options={toOptions(l.industry)} />
          </Field>
          <Field id="lead_source" label={f.leadSource} error={e.lead_source}>
            <Select id="lead_source" defaultValue={str("lead_source")} placeholder={t.notChosen} options={toOptions(l.leadSource)} />
          </Field>
          <fieldset className="flex flex-col gap-1">
            <legend className="text-sm font-semibold">{f.woodSpecies}</legend>
            <div className="flex flex-wrap gap-x-6">
              {toOptions(l.woodSpecies).map((o) => (
                <Checkbox key={o.value} id={`wood_species_${o.value}`} name="wood_species" value={o.value} label={o.label}
                  defaultChecked={list("wood_species").includes(o.value)} />
              ))}
            </div>
            {e.wood_species && <p className="text-sm font-semibold text-overdue">{e.wood_species}</p>}
          </fieldset>
          {money("annual_potential_amount", "annual_potential_currency", f.annualPotential, eg(250000))}
          {text("annual_potential_m3", f.annualPotentialM3, { inputMode: "decimal", placeholder: eg(1500) })}
          {money("customer_turnover_amount", "customer_turnover_currency", f.turnover, eg(25000000))}
          {text("employee_count", f.employees, { inputMode: "numeric" })}
          {text("customer_since", f.customerSince, { type: "date" })}
        </div>
      </Card>

      <CompetitorFields
        competitors={competitors}
        initial={{ status: str("competitor_status"), ids: list("competitor_ids"), main: str("main_competitor_id"), own: str("own_production") === "on", note: str("current_suppliers") }}
        error={e.competitor_status}
        noteError={e.current_suppliers}
      />

      <Card>
        <SectionTitle>{t.ourSales}</SectionTitle>
        <p className="mb-4 text-ink-muted">
          {t.ourSalesText}
        </p>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {text("sales_12m_amount", f.sales12, { inputMode: "decimal" })}
          {text("sales_24m_amount", f.sales24, { inputMode: "decimal" })}
          {text("sales_36m_amount", f.sales36, { inputMode: "decimal" })}
          {text("sales_12m_volume_m3", f.salesM3, { inputMode: "decimal", placeholder: eg(850) })}
          <Field id="sales_currency" label={f.currency} error={e.sales_currency}>
            <Select id="sales_currency" defaultValue={str("sales_currency", "DKK")} options={currencyOptions} />
          </Field>
          {text("sales_as_of", f.salesAsOf, { type: "date" })}
        </div>
      </Card>

      <div className="sticky bottom-16 z-10 -mx-4 flex flex-wrap gap-3 border-t border-line bg-cream/95 px-4 py-3 backdrop-blur lg:bottom-0 lg:mx-0 lg:rounded-card lg:border lg:bg-white lg:px-5">
        <Button type="submit" size="lg" disabled={pending}>{pending ? messages.common.saving : submitLabel}</Button>
        <ButtonLink href={cancelHref} variant="ghost" size="lg">{messages.common.cancel}</ButtonLink>
      </div>
    </form>
  );
}
