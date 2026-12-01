import "server-only";
import { createClient } from "@/lib/supabase/server";

/** Everything the customer card shows besides the customer itself. */

export async function getContacts(organizationId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("contacts")
    .select("id, full_name, title, department, email, phone, mobile, buying_role, is_primary, has_left, notes, anonymized_at")
    .eq("organization_id", organizationId)
    .order("has_left")
    .order("is_primary", { ascending: false })
    .order("full_name");
  if (error) throw new Error(`Kunne ikke hente kontaktpersoner: ${error.message}`);
  return data ?? [];
}
export type Contact = Awaited<ReturnType<typeof getContacts>>[number];

export async function getTimeline(organizationId: string, limit: number) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("interactions")
    .select(
      "id, type, occurred_on, subject, summary, source, owner_id, created_by, created_at, " +
        "interaction_contacts(contact_id), " +
        "interaction_emails(from_address, to_addresses, cc_addresses, sent_at), " +
        "documents(id, file_name, size_bytes, upload_status, deleted_at)",
    )
    .eq("organization_id", organizationId)
    .order("occurred_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit + 1);
  if (error) throw new Error(`Kunne ikke hente tidslinjen: ${error.message}`);
  const rows = (data ?? []) as unknown as TimelineRow[];
  return { items: rows.slice(0, limit), hasMore: rows.length > limit };
}

export type TimelineRow = {
  id: string;
  type: "physical_visit" | "virtual_meeting" | "phone" | "email" | "other" | "note";
  occurred_on: string;
  subject: string | null;
  summary: string | null;
  source: "manual" | "email_file" | "data_import";
  owner_id: string;
  created_by: string | null;
  created_at: string;
  interaction_contacts: { contact_id: string }[];
  interaction_emails: { from_address: string | null; to_addresses: string | null; cc_addresses: string | null; sent_at: string | null } | null;
  documents: { id: string; file_name: string; size_bytes: number; upload_status: "pending" | "ready"; deleted_at: string | null }[];
};

export async function getTasks(organizationId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tasks")
    .select("id, type, due_on, due_time, note, contact_id, owner_id, completed_at")
    .eq("organization_id", organizationId)
    .or(`completed_at.is.null,completed_at.gte.${new Date(Date.now() - 30 * 86400000).toISOString()}`)
    .order("completed_at", { ascending: false, nullsFirst: true })
    .order("due_on")
    .order("due_time", { nullsFirst: false });
  if (error) throw new Error(`Kunne ikke hente påmindelser: ${error.message}`);
  return data ?? [];
}
export type Task = Awaited<ReturnType<typeof getTasks>>[number];

export async function getDocuments(organizationId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("documents")
    .select("id, file_name, category, size_bytes, interaction_id, created_at, created_by")
    .eq("organization_id", organizationId)
    .eq("upload_status", "ready")
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Kunne ikke hente dokumenter: ${error.message}`);
  return data ?? [];
}
export type DocumentRow = Awaited<ReturnType<typeof getDocuments>>[number];

/** Maximum upload size from Indstillinger (MB). */
export async function getMaxFileSizeMb(): Promise<number> {
  const supabase = await createClient();
  const { data } = await supabase.from("settings").select("max_file_size_mb").eq("id", 1).maybeSingle();
  return data?.max_file_size_mb ?? 25;
}

/** Open planned visits for one customer, earliest first. */
export async function getPlannedVisits(organizationId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("planned_visits")
    .select("id, planned_on, note, responsible_id")
    .eq("organization_id", organizationId)
    .eq("status", "planned")
    .order("planned_on");
  if (error) throw new Error(`Kunne ikke hente planlagte besøg: ${error.message}`);
  return data ?? [];
}
export type PlannedVisit = Awaited<ReturnType<typeof getPlannedVisits>>[number];
