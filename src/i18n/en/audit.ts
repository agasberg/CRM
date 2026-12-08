import type { Messages } from "../messages";

export const audit: Messages["audit"] = {
  table: {
    organizations: "Customer", contacts: "Contact person", interactions: "Interaction", planned_visits: "Planned visit",
    sales_cases: "Sales case", documents: "Document", tasks: "Reminder", settings: "Settings", app_users: "User", import_batches: "Import",
  },
  action: {
    insert: "Created", update: "Changed", soft_delete: "Deleted (recycle bin)", restore: "Restored", hard_delete: "Permanently deleted",
    export: "Exported", anonymize: "Anonymised", import_rollback: "Import rolled back",
  },
  field: {
    name: "Name", customer_number: "Customer number", bc_customer_no: "BC customer number", registration_number: "CVR / reg. no.",
    customer_class: "Customer class", status: "Status", account_manager_id: "Account manager", parent_organization_id: "Parent company",
    street: "Address", postal_code: "Postcode", city: "City", country: "Country", market: "Market / region", industry: "Industry",
    main_phone: "Main phone", general_email: "General email", website: "Website", key_info: "Key info and agreements",
    visit_policy: "Regular visits", visit_exemption_reason: "Reason for no regular visits", annual_potential_amount: "Annual potential",
    annual_potential_currency: "Currency (potential)", annual_potential_m3: "Potential m³", lead_source: "Source", wood_species: "Wood species",
    full_name: "Name", title: "Title", department: "Department", email: "Email", phone: "Phone", mobile: "Mobile", notes: "Notes",
    is_primary: "Primary contact", has_left: "Has left", buying_role: "Buying role",
    type: "Type", occurred_on: "Date", subject: "Subject", summary: "Summary", owner_id: "Owner",
    planned_on: "Planned date", responsible_id: "Responsible", note: "Note", due_on: "Date", due_time: "Time", completed_at: "Completed",
    stage: "Stage", outcome: "Outcome", outcome_reason: "Reason", amount: "Amount", final_amount: "Final amount", currency: "Currency",
    quote_date: "Quote date", expected_close_date: "Expected close", closed_on: "Closed", contact_id: "Contact person",
    file_name: "File name", category: "Category", deleted_at: "Deleted",
  },
  page: {
    eyebrow: "Administration",
    title: "Audit log",
    intro: (months) =>
      `All creations, changes, deletions and exports are recorded automatically. Entries older than ${months} months are deleted by the nightly clean-up. Showing the latest 300.`,
    type: "Type",
    all: "All",
    filter: "Filter",
    reset: "Reset",
    time: "Time",
    user: "User",
    action: "Action",
    fields: "Fields",
    open: "open",
    history: "history",
  },
  trash: {
    title: "Recycle bin",
    intro: (days) =>
      `Deleted records stay here for ${days} days and are then removed for good by the nightly clean-up. Only administrators can see the recycle bin and restore.`,
    empty: "The recycle bin is empty",
    caption: "Deleted records",
    name: "Name",
    deleted: "Deleted",
    deletedBy: "Deleted by",
    restore: "Restore",
    customer: "customer",
    restoreFailed: "Could not restore.",
    restored: "Restored.",
  },
  redacted: "Personal data removed",
};
