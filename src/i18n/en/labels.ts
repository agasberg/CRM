import type { Messages } from "../messages";

export const labels: Messages["labels"] = {
  organizationStatus: { prospect: "Prospect", active: "Active", inactive: "Inactive" },
  customerClass: { A: "A", B: "B", C: "C" },
  industry: { window: "Windows", furniture: "Furniture", diy: "DIY", stairs: "Stairs", coffins: "Coffins", wine_boxes: "Wine boxes", cheese_boards: "Cheese boards", other: "Other" },
  leadSource: { trade_fair: "Trade fair", inbound: "Inbound enquiry", outbound: "Own prospecting", referral: "Referral", other: "Other" },
  woodSpecies: { pine: "Pine", spruce: "Spruce" },
  salesSource: { manual: "entered", import: "imported", erp: "from ERP" },
  buyingRole: { decision_maker: "Decision maker", influencer: "Influencer", user: "User" },
  interactionType: { physical_visit: "Site visit", virtual_meeting: "Online meeting", phone: "Phone", email: "Email", other: "Other", note: "Note" },
  taskType: { reminder: "Reminder", call: "Call", email: "Send email", quote: "Send quote", other: "Other" },
  plannedVisitStatus: { planned: "Planned", completed: "Completed", cancelled: "Cancelled" },
  salesStage: { lead: "Lead", opportunity: "Opportunity", closed: "Closed" },
  salesOutcome: { won: "Won", lost: "Lost", cancelled: "Cancelled" },
  documentCategory: { agreement: "Agreement", quote: "Quote", email: "Email", other: "Other" },
  role: { admin: "Admin", sales: "Sales rep", read_only: "Read only" },
  visitState: { never_visited: "Never visited", overdue: "Overdue", due_soon: "Due soon", ok: "On track", none: "No visit", exempt: "No regular visits" },
  visitPolicy: { follow_class: "Follow the customer class", none: "No regular visits" },
  visitExemptionReason: { low_potential: "Low potential", remote_only: "Deals online/by phone only", geography: "Geography", customer_request: "Customer's wish", other: "Other" },
  visitSource: { planned: "Planned", calculated: "Calculated", never_visited: "Never visited", exempt: "No regular visits", none: "" },
  country: {
    DK: "Denmark", SE: "Sweden", NO: "Norway", DE: "Germany", FI: "Finland", NL: "Netherlands", BE: "Belgium", LU: "Luxembourg",
    PL: "Poland", GB: "United Kingdom", IS: "Iceland", FO: "Faroe Islands", GL: "Greenland",
  },
};
