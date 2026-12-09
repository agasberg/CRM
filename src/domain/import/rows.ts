/**
 * Import: building CRM rows from spreadsheet rows.
 * Pure functions, used in the browser for the preview and on the server
 * (which re-validates everything before saving).
 */
import { z } from "zod";
import { organizationSchema, type Currency, type OrganizationInput } from "@/domain/organizations/schema";
import type { TargetField } from "./fields";
import { issueText } from "@/domain/validation";
import type { Messages } from "@/i18n/messages";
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
import { parseCompetitorText, type CompetitorChoice } from "./competitors";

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
  m: Messages,
  competitors: CompetitorChoice[] = [],
): BuiltRow {
  const t = m.importer.rows;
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
    warnings.push(t.unknownCountry(text("country"), sheet.defaultCountry));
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
    if (!a.split) warnings.push(t.addressNotSplit);
  }

  const cls = parseClass(get("customer_class"));
  if (cls === undefined) warnings.push(t.unknownClass(text("customer_class"), options.defaultClass));
  else if (cls === null && mapping.includes("customer_class")) warnings.push(t.noClass(options.defaultClass));

  const status = parseStatus(get("status"));
  if (status === undefined) warnings.push(t.unknownStatus(text("status")));

  let managerId = options.defaultAccountManagerId;
  const managerName = text("account_manager");
  if (managerName) {
    const u = matchUser(managerName, users);
    if (u) managerId = u.id;
    else warnings.push(t.unknownSeller(managerName));
  }

  const money = (field: TargetField, label: string): { value: number | null; currency: Currency | null } => {
    const a = parseAmount(get(field));
    if (a === undefined) {
      warnings.push(t.notNumber(label, text(field)));
      return { value: null, currency: null };
    }
    return a ? a : { value: null, currency: null };
  };
  const potential = money("annual_potential_amount", t.potential);
  const turnover = money("customer_turnover_amount", t.turnover);
  const m3 = money("annual_potential_m3", t.potentialM3);
  const employees = money("employee_count", t.employees);
  const s12 = money("sales_12m_amount", t.sales12);
  const s24 = money("sales_24m_amount", t.sales24);
  const s36 = money("sales_36m_amount", t.sales36);
  const v12 = money("sales_12m_volume_m3", t.volume12);

  const wood = parseWoodSpecies(get("wood_species"));
  if (wood.unknown.length) warnings.push(t.unknownWood(wood.unknown.join(", ")));

  // Competitors: matched to the list; the cell itself is kept as the note.
  const competitorText = text("competitors");
  const comp = parseCompetitorText(competitorText, competitors);
  if (comp.unknown.length) warnings.push(t.unknownCompetitor(comp.unknown.join(", ")));
  const note = [competitorText, text("current_suppliers")].filter(Boolean).join("\n");

  const date = (field: TargetField, label: string) => {
    const d = parseDate(get(field));
    if (d === undefined) {
      warnings.push(t.notDate(label, text(field)));
      return null;
    }
    return d;
  };
  const lastContact = date("last_contact_on", t.lastContact);
  if (lastContact && lastContact > new Date().toISOString().slice(0, 10)) {
    warnings.push(t.futureContact);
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
    current_suppliers: note,
    competitor_status: comp.competitor_status ?? "",
    competitor_ids: comp.competitor_ids,
    main_competitor_id: "",
    own_production: comp.own_production ? "on" : "",
    customer_since: date("customer_since", t.customerSince) ?? "",
    sales_12m_amount: s12.value,
    sales_24m_amount: s24.value,
    sales_36m_amount: s36.value,
    sales_12m_volume_m3: v12.value,
    sales_currency: s12.currency ?? s24.currency ?? s36.currency ?? sheet.currency,
    sales_as_of: "",
    key_info: text("key_info"),
  };

  if (!raw.name) errors.push(t.nameMissing);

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
        if (key !== "name") errors.push(`${key}: ${issueText(m, issue.message)}`);
        continue;
      }
      dropped.push(`${t.field[key] ?? key} (${issueText(m, issue.message).toLowerCase()})`);
      retry[key] = Array.isArray(retry[key]) ? [] : typeof retry[key] === "number" ? null : "";
    }
    if (dropped.length) warnings.push(t.dropped(dropped.join("; ")));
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
        errors.push(...again.error.issues.map((i) => issueText(m, i.message)));
      }
    }
  }

  return { index: position.index, sheet: sheet.name, excelRow: position.excelRow, values: errors.length ? null : values, errors, warnings };
}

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
