import "server-only";
import { createClient } from "@/lib/supabase/server";

/**
 * GDPR export: everything the CRM holds about one customer or one contact
 * person, as structured JSON (right of access / data portability).
 * The export itself is written to the change log.
 */
export async function exportCustomer(organizationId: string) {
  const supabase = await createClient();
  const one = async <T,>(p: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<T> => {
    const { data, error } = await p;
    if (error) throw new Error(error.message);
    return data;
  };
  const customer = (await one(supabase.from("organizations").select("*").eq("id", organizationId).maybeSingle())) as
    | (Record<string, unknown> & { name: string })
    | null;
  if (!customer) return null;
  const [contacts, interactions, emails, links, tasks, visits, sales, documents] = await Promise.all([
    one(supabase.from("contacts").select("*").eq("organization_id", organizationId)),
    one(supabase.from("interactions").select("*").eq("organization_id", organizationId).order("occurred_on")),
    one(supabase.from("interaction_emails").select("*, interactions!inner(organization_id)").eq("interactions.organization_id", organizationId)),
    one(supabase.from("interaction_contacts").select("interaction_id, contact_id, interactions!inner(organization_id)").eq("interactions.organization_id", organizationId)),
    one(supabase.from("tasks").select("*").eq("organization_id", organizationId)),
    one(supabase.from("planned_visits").select("*").eq("organization_id", organizationId)),
    one(supabase.from("sales_cases").select("*").eq("organization_id", organizationId)),
    one(supabase.from("documents").select("id, file_name, category, mime_type, size_bytes, interaction_id, created_at, created_by").eq("organization_id", organizationId)),
  ]);
  await supabase.rpc("log_event", { p_action: "export", p_table: "organizations", p_record_id: organizationId });
  return {
    exported_at: new Date().toISOString(),
    note: "Dokumentfiler er ikke med i filen, men kan hentes fra kundekortet.",
    customer,
    contacts,
    interactions,
    // Drop the join helper column "interactions" from each row.
    interaction_emails: (emails ?? []).map((e) => withoutJoin(e)),
    interaction_contacts: (links ?? []).map((l) => withoutJoin(l)),
    reminders: tasks,
    planned_visits: visits,
    sales_cases: sales,
    documents,
  };
}

export async function exportContact(contactId: string) {
  const supabase = await createClient();
  const { data: contact } = await supabase.from("contacts").select("*, organizations(id, name)").eq("id", contactId).maybeSingle();
  if (!contact) return null;
  const { data: links } = await supabase.from("interaction_contacts").select("interaction_id").eq("contact_id", contactId);
  const ids = (links ?? []).map((l) => l.interaction_id);
  const [interactions, emails, tasks, sales] = await Promise.all([
    ids.length ? supabase.from("interactions").select("id, type, occurred_on, subject, summary, created_at").in("id", ids).order("occurred_on") : Promise.resolve({ data: [] }),
    ids.length ? supabase.from("interaction_emails").select("*").in("interaction_id", ids) : Promise.resolve({ data: [] }),
    supabase.from("tasks").select("id, type, due_on, note, completed_at").eq("contact_id", contactId),
    supabase.from("sales_cases").select("id, title, stage, outcome, amount").eq("contact_id", contactId),
  ]);
  await supabase.rpc("log_event", { p_action: "export", p_table: "contacts", p_record_id: contactId });
  return {
    exported_at: new Date().toISOString(),
    contact,
    interactions_with_this_person: interactions.data,
    emails: emails.data,
    reminders: tasks.data,
    sales_cases: sales.data,
  };
}

function withoutJoin<T extends { interactions?: unknown }>(row: T): Omit<T, "interactions"> {
  const copy: Partial<T> = { ...row };
  delete copy.interactions;
  return copy as Omit<T, "interactions">;
}
