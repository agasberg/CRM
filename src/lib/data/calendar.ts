import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { CalendarEvent } from "@/domain/calendar/ics";
import type { Messages } from "@/i18n/messages";
import type { Database } from "@/lib/supabase/database.types";

type Org = { name: string; street: string | null; postal_code: string | null; city: string | null } | null;
type VisitRow = { id: string; planned_on: string; note: string | null; organization_id: string; organizations: Org };
type TaskRow = {
  id: string; type: Database["public"]["Enums"]["task_type"]; due_on: string; due_time: string | null; note: string | null;
  organization_id: string | null; organizations: { name: string } | null; contacts: { full_name: string } | null;
};

const visitSelect = "id, planned_on, note, organization_id, organizations(name, street, postal_code, city)";
const taskSelect = "id, type, due_on, due_time, note, organization_id, organizations(name), contacts(full_name)";

function visitEvent(m: Messages, v: VisitRow, baseUrl: string): CalendarEvent {
  const o = v.organizations;
  return {
    uid: `visit-${v.id}@crm`,
    title: m.today.ics.visit(o?.name ?? m.today.ics.customerFallback),
    date: v.planned_on,
    location: o ? [o.street, [o.postal_code, o.city].filter(Boolean).join(" ")].filter(Boolean).join(", ") : null,
    description: v.note,
    url: `${baseUrl}/kunder/${v.organization_id}`,
  };
}

function taskEvent(m: Messages, t: TaskRow, baseUrl: string): CalendarEvent {
  const who = [t.organizations?.name, t.contacts?.full_name].filter(Boolean).join(", ");
  return {
    uid: `task-${t.id}@crm`,
    title: `${m.labels.taskType[t.type]}: ${t.note?.split("\n")[0] || who || m.today.ics.reminderFallback}`.slice(0, 200),
    date: t.due_on,
    time: t.due_time,
    description: [who && m.today.ics.customer(who), t.note].filter(Boolean).join("\n"),
    url: t.organization_id ? `${baseUrl}/kunder/${t.organization_id}` : `${baseUrl}/i-dag`,
  };
}

/** One planned visit (only open ones), or null. RLS decides what the user may see. */
export async function getVisitEvent(m: Messages, id: string, baseUrl: string): Promise<CalendarEvent | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("planned_visits").select(visitSelect).eq("id", id).eq("status", "planned").maybeSingle();
  return data ? visitEvent(m, data as unknown as VisitRow, baseUrl) : null;
}

/** One open task, or null. */
export async function getTaskEvent(m: Messages, id: string, baseUrl: string): Promise<CalendarEvent | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("tasks").select(taskSelect).eq("id", id).is("completed_at", null).maybeSingle();
  return data ? taskEvent(m, data as unknown as TaskRow, baseUrl) : null;
}

/** The user's own planned visits and open tasks from `from` to `to` (inclusive). */
export async function getMyEvents(m: Messages, userId: string, from: string, to: string, baseUrl: string): Promise<CalendarEvent[]> {
  const supabase = await createClient();
  const [visits, tasks] = await Promise.all([
    supabase.from("planned_visits").select(visitSelect).eq("responsible_id", userId).eq("status", "planned")
      .gte("planned_on", from).lte("planned_on", to).order("planned_on"),
    supabase.from("tasks").select(taskSelect).eq("owner_id", userId).is("completed_at", null)
      .gte("due_on", from).lte("due_on", to).order("due_on"),
  ]);
  if (visits.error) throw new Error(`Kunne ikke hente besøg: ${visits.error.message}`);
  if (tasks.error) throw new Error(`Kunne ikke hente opgaver: ${tasks.error.message}`);
  return [
    ...(visits.data as unknown as VisitRow[]).map((v) => visitEvent(m, v, baseUrl)),
    ...(tasks.data as unknown as TaskRow[]).map((t) => taskEvent(m, t, baseUrl)),
  ];
}
