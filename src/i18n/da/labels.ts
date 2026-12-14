/**
 * Names for database values (status, class, types ...). The database stores
 * English codes; these are what the user sees. English is in ../en/labels.ts.
 */
import type { Database } from "@/lib/supabase/database.types";

type Enums = Database["public"]["Enums"];

/** Visit state as calculated by the database view organization_visit_status. */
export type VisitState = "never_visited" | "overdue" | "due_soon" | "ok" | "none" | "exempt";

export const labels = {
  organizationStatus: { prospect: "Potentiel", active: "Aktiv", inactive: "Inaktiv" } as Record<Enums["organization_status"], string>,
  customerClass: { A: "A", B: "B", C: "C" } as Record<Enums["customer_class"], string>,
  industry: { window: "Vindue", furniture: "Møbel", diy: "DIY", stairs: "Trappe", coffins: "Kister", wine_boxes: "Vinkasser", cheese_boards: "Osteplader", other: "Andre" } as Record<Enums["industry"], string>,
  leadSource: { trade_fair: "Messe", inbound: "Henvendelse", outbound: "Egen opsøgning", referral: "Anbefaling", other: "Andet" } as Record<Enums["lead_source"], string>,
  woodSpecies: { pine: "Fyr", spruce: "Gran" } as Record<Enums["wood_species"], string>,
  salesSource: { manual: "indtastet", import: "importeret", erp: "fra ERP" } as Record<Enums["sales_figures_source"], string>,
  buyingRole: { decision_maker: "Beslutningstager", influencer: "Påvirker", user: "Bruger" } as Record<Enums["buying_role"], string>,
  interactionType: { physical_visit: "Fysisk besøg", virtual_meeting: "Virtuelt møde", phone: "Telefon", email: "E-mail", other: "Andet", note: "Note" } as Record<Enums["interaction_type"], string>,
  taskType: { reminder: "Påmindelse", call: "Ring", email: "Send e-mail", quote: "Send tilbud", other: "Andet" } as Record<Enums["task_type"], string>,
  plannedVisitStatus: { planned: "Planlagt", completed: "Gennemført", cancelled: "Aflyst" } as Record<Enums["planned_visit_status"], string>,
  salesStage: { lead: "Lead", opportunity: "Salgsmulighed", closed: "Afsluttet" } as Record<Enums["sales_stage"], string>,
  salesOutcome: { won: "Vundet", lost: "Tabt", cancelled: "Annulleret" } as Record<Enums["sales_outcome"], string>,
  documentCategory: { agreement: "Aftale", quote: "Tilbud", email: "E-mail", other: "Andet" } as Record<Enums["document_category"], string>,
  role: { admin: "Admin", sales: "Sælger", read_only: "Læseadgang" } as Record<Enums["app_role"], string>,
  visitState: { never_visited: "Aldrig besøgt", overdue: "Forfalden", due_soon: "Snart", ok: "I orden", none: "Intet besøg", exempt: "Ingen faste besøg" } as Record<VisitState, string>,
  visitPolicy: { follow_class: "Følg kundeklassen", none: "Ingen faste besøg" } as Record<Enums["visit_policy"], string>,
  visitExemptionReason: { low_potential: "Lavt potentiale", remote_only: "Handler kun online/telefonisk", geography: "Geografi", customer_request: "Kundens ønske", other: "Andet" } as Record<Enums["visit_exemption_reason"], string>,
  visitSource: { planned: "Planlagt", calculated: "Beregnet", never_visited: "Aldrig besøgt", exempt: "Ingen faste besøg", none: "" } as Record<string, string>,
  /** Countries offered in forms (ISO code → name). Extend as needed (also in English). */
  country: {
    DK: "Danmark", SE: "Sverige", NO: "Norge", DE: "Tyskland", FI: "Finland", NL: "Holland", BE: "Belgien", LU: "Luxembourg",
    PL: "Polen", GB: "Storbritannien", IS: "Island", FO: "Færøerne", GL: "Grønland",
  } as Record<string, string>,
};
