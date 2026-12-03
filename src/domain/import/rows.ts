/**
 * Import: building CRM rows from spreadsheet rows.
 * Pure functions, used in the browser for the preview and on the server
 * (which re-validates everything before saving).
 */
import { z } from "zod";
import { organizationSchema, type Currency, type OrganizationInput } from "@/domain/organizations/schema";
import type { TargetField } from "./fields";
import {
  cellText,
  parseAmount,
  parseClass,
  parseCountry,
  parseDate,
  parseIndustry,
  parseLeadSource,
  parseStatus,
  parseWoodSpecies,
  splitAddress,
  type Cell,
} from "./values";

export type SheetSettings = {
  /** Sheet (tab) name in the workbook. */
  name: string;
  /** Market/region written on every customer from this sheet. */
  market: string;
  /** Currency for amounts without a currency sign. */
  currency: Currency;
  /** Country when the row has none. */
  defaultCountry: string;
};

export type ImportOptions = {
  status: "prospect" | "active" | "inactive";
  /** How "Last visit / contact" counts: a physical visit resets the visit clock. */
  lastContactType: "physical_visit" | "other";
  /** Class when the cell is empty or unreadable. */
  defaultClass: "A" | "B" | "C";
  /** Account manager when the cell is empty or the name is unknown. */
  defaultAccountManagerId: string;
};

export type User = { id: string; full_name: string };

export type BuiltRow = {
  /** Position in the whole import (across sheets). */
  index: number;
  sheet: string;
  /** Row number as shown in Excel (1 = header). */
  excelRow: number;
  values: ImportRowValues | null;
  errors: string[];
  warnings: string[];
};

/** What is sent to the server for one customer. */
export type ImportRowValues = OrganizationInput & {
  last_contact_on: string | null;
  last_contact_type: "physical_visit" | "other" | null;
  comment: string | null;
};

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();

/** Matches "Peter", "Peter Hansen" or initials "PH" against the users. */
export function matchUser(name: string, users: User[]): User | null {
  const n = fold(name);
  if (!n) return null;
  const exact = users.find((u) => fold(u.full_name) === n);
  if (exact) return exact;
  const initials = (u: User) => u.full_name.split(/\s+/).map((p) => p[0]).join("").toLowerCase();
  const byInitials = users.filter((u) => initials(u) === n.replace(/[^a-zæøå]/g, ""));
  if (byInitials.length === 1) return byInitials[0];
  const byFirst = users.filter((u) => fold(u.full_name).split(" ")[0] === n || fold(u.full_name).startsWith(n + " "));
  return byFirst.length === 1 ? byFirst[0] : null;
}

/** Builds one CRM row. `cells[i]` belongs to the column mapped as `mapping[i]`. */
export function buildRow(
  cells: Cell[],
  mapping: TargetField[],
  sheet: SheetSettings,
  options: ImportOptions,
  users: User[],
  position: { index: number; excelRow: number },
): BuiltRow {
  const errors: string[] = [];
  const warnings: string[] = [];
  const get = (field: TargetField): Cell => {
    const i = mapping.indexOf(field);
    return i >= 0 ? cells[i] : null;
  };
  const text = (field: TargetField) => cellText(get(field));

  // Country first: the address and registration number depend on it.
  let country = parseCountry(get("country"));
  if (country === undefined) {
    warnings.push(`Ukendt land "${text("country")}" – ${sheet.defaultCountry} er brugt`);
    country = null;
  }
  const countryCode = country ?? sheet.defaultCountry;

  let street = text("street") || null;
  let postal = text("postal_code") || null;
  let city = text("city") || null;
  if (mapping.includes("address") && text("address")) {
    const a = splitAddress(get("address"), countryCode);
    street = street ?? a.street;
    postal = postal ?? a.postal_code;
    city = city ?? a.city;
    if (!a.split) warnings.push("Adressen kunne ikke deles op – hele adressen står i Gade");
  }

  const cls = parseClass(get("customer_class"));
  if (cls === undefined) warnings.push(`Ukendt kundeklasse "${text("customer_class")}" – ${options.defaultClass} er brugt`);
  else if (cls === null && mapping.includes("customer_class")) warnings.push(`Ingen kundeklasse – ${options.defaultClass} er brugt`);

  const status = parseStatus(get("status"));
  if (status === undefined) warnings.push(`Ukendt status "${text("status")}" – den valgte standard er brugt`);

  let managerId = options.defaultAccountManagerId;
  const managerName = text("account_manager");
  if (managerName) {
    const u = matchUser(managerName, users);
    if (u) managerId = u.id;
    else warnings.push(`Sælgeren "${managerName}" findes ikke som bruger – standard-ansvarlig er brugt`);
  }

  const money = (field: TargetField, label: string): { value: number | null; currency: Currency | null } => {
    const a = parseAmount(get(field));
    if (a === undefined) {
      warnings.push(`${label}: "${text(field)}" kunne ikke læses som et tal og er udeladt`);
      return { value: null, currency: null };
    }
    return a ? a : { value: null, currency: null };
  };
  const potential = money("annual_potential_amount", "Potentiale");
  const turnover = money("customer_turnover_amount", "Omsætning");
  const m3 = money("annual_potential_m3", "Potentiale i m³");
  const employees = money("employee_count", "Antal ansatte");
  const s12 = money("sales_12m_amount", "Salg 12 mdr.");
  const s24 = money("sales_24m_amount", "Salg 24 mdr.");
  const s36 = money("sales_36m_amount", "Salg 36 mdr.");
  const v12 = money("sales_12m_volume_m3", "Købt m³ 12 mdr.");

  const wood = parseWoodSpecies(get("wood_species"));
  if (wood.unknown.length) warnings.push(`Træsorter der ikke er på listen (Fyr, Gran), er udeladt: ${wood.unknown.join(", ")}`);

  const date = (field: TargetField, label: string) => {
    const d = parseDate(get(field));
    if (d === undefined) {
      warnings.push(`${label}: "${text(field)}" er ikke en gyldig dato og er udeladt`);
      return null;
    }
    return d;
  };
  const lastContact = date("last_contact_on", "Seneste besøg/kontakt");
  if (lastContact && lastContact > new Date().toISOString().slice(0, 10)) {
    warnings.push("Seneste besøg/kontakt ligger i fremtiden");
  }

  const raw = {
    name: text("name"),
    status: status ?? options.status,
    customer_class: cls ?? options.defaultClass,
    account_manager_id: managerId,
    registration_number: text("registration_number"),
    customer_number: text("customer_number"),
    website: text("website"),
    street: street ?? "",
    postal_code: postal ?? "",
    city: city ?? "",
    country: countryCode,
    market: text("market") || sheet.market,
    main_phone: text("main_phone"),
    general_email: text("general_email"),
    industry: parseIndustry(get("industry")) ?? "",
    lead_source: parseLeadSource(get("lead_source")) ?? "",
    employee_count: employees.value === null ? null : Math.round(employees.value),
    wood_species: wood.species,
    annual_potential_amount: potential.value,
    annual_potential_currency: potential.currency ?? sheet.currency,
    annual_potential_m3: m3.value,
    customer_turnover_amount: turnover.value,
    customer_turnover_currency: turnover.currency ?? sheet.currency,
    current_suppliers: text("current_suppliers"),
    customer_since: date("customer_since", "Kunde siden") ?? "",
    sales_12m_amount: s12.value,
    sales_24m_amount: s24.value,
    sales_36m_amount: s36.value,
    sales_12m_volume_m3: v12.value,
    sales_currency: s12.currency ?? s24.currency ?? s36.currency ?? sheet.currency,
    sales_as_of: "",
    key_info: text("key_info"),
  };

  if (!raw.name) errors.push("Kundenavn mangler");

  const parsed = organizationSchema.safeParse(raw);
  let values: ImportRowValues | null = null;
  if (parsed.success) {
    values = {
      ...parsed.data,
      last_contact_on: lastContact,
      last_contact_type: lastContact ? options.lastContactType : null,
      comment: text("comment") || null,
    };
  } else {
    // Drop invalid optional fields with a warning instead of failing the row.
    const dropped: string[] = [];
    const retry: Record<string, unknown> = { ...raw };
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0]);
      if (["name", "status", "customer_class", "account_manager_id"].includes(key)) {
        if (key !== "name") errors.push(`${key}: ${issue.message}`);
        continue;
      }
      dropped.push(`${fieldLabel(key)} (${issue.message.toLowerCase()})`);
      retry[key] = Array.isArray(retry[key]) ? [] : typeof retry[key] === "number" ? null : "";
    }
    if (dropped.length) warnings.push(`Udeladt: ${dropped.join("; ")}`);
    if (errors.length === 0) {
      const again = organizationSchema.safeParse(retry);
      if (again.success) {
        values = {
          ...again.data,
          last_contact_on: lastContact,
          last_contact_type: lastContact ? options.lastContactType : null,
          comment: text("comment") || null,
        };
      } else {
        errors.push(...again.error.issues.map((i) => i.message));
      }
    }
  }

  return { index: position.index, sheet: sheet.name, excelRow: position.excelRow, values: errors.length ? null : values, errors, warnings };
}

const labels: Record<string, string> = {
  registration_number: "CVR/reg.nr.",
  website: "website",
  general_email: "e-mail",
  employee_count: "antal ansatte",
  annual_potential_amount: "potentiale",
  annual_potential_m3: "potentiale i m³",
  customer_turnover_amount: "omsætning",
  customer_since: "kunde siden",
  street: "gade",
  postal_code: "postnr.",
  city: "by",
  main_phone: "telefon",
  customer_number: "kundenummer",
  current_suppliers: "leverandører",
  key_info: "vigtig info",
  market: "marked",
};
const fieldLabel = (k: string) => labels[k] ?? k;

/** True when a spreadsheet row has no content at all. */
export function isEmptyRow(cells: Cell[]): boolean {
  return cells.every((c) => cellText(c) === "");
}

/** Server-side schema for one row sent from the browser. */
export const importRowSchema = z
  .object({
    last_contact_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
    last_contact_type: z.enum(["physical_visit", "other"]).nullable(),
    comment: z.string().max(10000).nullable(),
  })
  .passthrough();
