/**
 * All Danish UI texts for database values (enums) and shared labels.
 * Database values are English; this file translates them for the user.
 * To rename something in the UI, change it here.
 */
import type { Database } from "@/lib/supabase/database.types";

type Enums = Database["public"]["Enums"];

export const organizationStatusLabel: Record<Enums["organization_status"], string> = {
  prospect: "Potentiel",
  active: "Aktiv",
  inactive: "Inaktiv",
};

export const customerClassLabel: Record<Enums["customer_class"], string> = {
  A: "A",
  B: "B",
  C: "C",
};

export const industryLabel: Record<Enums["industry"], string> = {
  window: "Vindue",
  furniture: "Møbel",
  diy: "DIY",
  stairs: "Trappe",
  other: "Andre",
};

export const leadSourceLabel: Record<Enums["lead_source"], string> = {
  trade_fair: "Messe",
  inbound: "Henvendelse",
  outbound: "Egen opsøgning",
  referral: "Anbefaling",
  other: "Andet",
};

export const woodSpeciesLabel: Record<Enums["wood_species"], string> = {
  pine: "Fyr",
  spruce: "Gran",
};

export const currencyLabel: Record<string, string> = {
  DKK: "DKK",
  EUR: "EUR",
  SEK: "SEK",
  NOK: "NOK",
  GBP: "GBP",
};

export const salesSourceLabel: Record<Enums["sales_figures_source"], string> = {
  manual: "indtastet",
  import: "importeret",
  erp: "fra ERP",
};

export const buyingRoleLabel: Record<Enums["buying_role"], string> = {
  decision_maker: "Beslutningstager",
  influencer: "Påvirker",
  user: "Bruger",
};

export const interactionTypeLabel: Record<Enums["interaction_type"], string> = {
  physical_visit: "Fysisk besøg",
  virtual_meeting: "Virtuelt møde",
  phone: "Telefon",
  email: "E-mail",
  other: "Andet",
  note: "Note",
};

export const taskTypeLabel: Record<Enums["task_type"], string> = {
  reminder: "Påmindelse",
  call: "Ring",
  email: "Send e-mail",
  quote: "Send tilbud",
  other: "Andet",
};

export const plannedVisitStatusLabel: Record<Enums["planned_visit_status"], string> = {
  planned: "Planlagt",
  completed: "Gennemført",
  cancelled: "Aflyst",
};

export const salesStageLabel: Record<Enums["sales_stage"], string> = {
  lead: "Lead",
  opportunity: "Salgsmulighed",
  closed: "Afsluttet",
};

export const salesOutcomeLabel: Record<Enums["sales_outcome"], string> = {
  won: "Vundet",
  lost: "Tabt",
  cancelled: "Annulleret",
};

export const documentCategoryLabel: Record<Enums["document_category"], string> = {
  agreement: "Aftale",
  quote: "Tilbud",
  email: "E-mail",
  other: "Andet",
};

export const roleLabel: Record<Enums["app_role"], string> = {
  admin: "Admin",
  sales: "Sælger",
  read_only: "Læseadgang",
};

/** Visit state as calculated by the database view organization_visit_status. */
export type VisitState = "never_visited" | "overdue" | "due_soon" | "ok" | "none" | "exempt";

export const visitStateLabel: Record<VisitState, string> = {
  never_visited: "Aldrig besøgt",
  overdue: "Forfalden",
  due_soon: "Snart",
  ok: "I orden",
  none: "Intet besøg",
  exempt: "Ingen faste besøg",
};

export const visitPolicyLabel: Record<Enums["visit_policy"], string> = {
  follow_class: "Følg kundeklassen",
  none: "Ingen faste besøg",
};

export const visitExemptionReasonLabel: Record<Enums["visit_exemption_reason"], string> = {
  low_potential: "Lavt potentiale",
  remote_only: "Handler kun online/telefonisk",
  geography: "Geografi",
  customer_request: "Kundens ønske",
  other: "Andet",
};

export const visitSourceLabel: Record<string, string> = {
  planned: "Planlagt",
  calculated: "Beregnet",
  never_visited: "Aldrig besøgt",
  exempt: "Ingen faste besøg",
  none: "",
};

/** Countries offered in forms (ISO code → Danish name). Extend as needed. */
export const countryLabel: Record<string, string> = {
  DK: "Danmark",
  SE: "Sverige",
  NO: "Norge",
  DE: "Tyskland",
  FI: "Finland",
  NL: "Holland",
  BE: "Belgien",
  LU: "Luxembourg",
  PL: "Polen",
  GB: "Storbritannien",
  IS: "Island",
  FO: "Færøerne",
  GL: "Grønland",
};

export function countryName(code: string | null | undefined): string {
  if (!code) return "";
  return countryLabel[code] ?? code;
}

/** Turn a label map into options for <Select>. */
export function toOptions<K extends string>(labels: Record<K, string>) {
  return (Object.entries(labels) as [K, string][]).map(([value, label]) => ({ value, label }));
}
