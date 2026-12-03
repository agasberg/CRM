"use server";
/**
 * Actions on the customer card: contacts, timeline, reminders and documents.
 * Every action re-checks the user's rights; the database checks them again (RLS).
 * Actions return { ok, message } because Next.js hides thrown error texts.
 */
import { createHash, randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUser, requireWriter } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { toDanishIsoDate } from "@/lib/format";
import { contactSchema } from "@/domain/contacts/schema";
import { interactionSchema } from "@/domain/interactions/schema";
import { taskSchema, taskToInteraction } from "@/domain/tasks/schema";
import { flattenErrors, formDataToObject, type FieldErrors } from "@/domain/organizations/schema";
import {
  allowedExtensions,
  contentMatchesExtension,
  extensionOf,
  isEmailFile,
  safeFileName,
  storageKey,
} from "@/domain/documents/file-types";
import { parseEmailFile } from "@/domain/documents/email";
import { getMaxFileSizeMb } from "@/lib/data/customer-card";
import { interactionTypeLabel, taskTypeLabel } from "@/i18n/da";

export type ActionResult = { ok: boolean; message?: string; errors?: FieldErrors; id?: string };

const uuid = z.uuid();
const refresh = (orgId: string) => {
  revalidatePath(`/kunder/${orgId}`);
  revalidatePath("/kunder");
  revalidatePath("/i-dag");
};

function denied(error: { code?: string } | null): ActionResult {
  return { ok: false, message: error?.code === "42501" ? "Du har ikke rettigheder til dette." : "Det lykkedes ikke. Prøv igen." };
}

async function softDelete(table: "contacts" | "interactions" | "tasks" | "documents", id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("soft_delete_record", { p_table: table, p_id: id });
  if (error) {
    return { ok: false, message: error.code === "42501" ? "Du kan kun slette det, du selv har oprettet." : "Kunne ikke slette." };
  }
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Contacts
// ---------------------------------------------------------------------------
export async function saveContact(orgId: string, contactId: string | null, formData: FormData): Promise<ActionResult> {
  await requireWriter();
  uuid.parse(orgId);
  const parsed = contactSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return { ok: false, errors: flattenErrors(parsed.error) };
  const supabase = await createClient();
  const { data, error } = contactId
    ? await supabase.from("contacts").update(parsed.data).eq("id", uuid.parse(contactId)).eq("organization_id", orgId).select("id").single()
    : await supabase.from("contacts").insert({ ...parsed.data, organization_id: orgId }).select("id").single();
  if (error) return denied(error);
  refresh(orgId);
  return { ok: true, id: data.id };
}

export async function deleteContact(orgId: string, contactId: string): Promise<ActionResult> {
  await requireWriter();
  const res = await softDelete("contacts", uuid.parse(contactId));
  if (res.ok) refresh(uuid.parse(orgId));
  return res;
}

// ---------------------------------------------------------------------------
// Timeline (interactions and notes)
// ---------------------------------------------------------------------------
export async function saveInteraction(orgId: string, interactionId: string | null, formData: FormData): Promise<ActionResult> {
  await requireWriter();
  uuid.parse(orgId);
  const parsed = interactionSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return { ok: false, errors: flattenErrors(parsed.error) };
  const v = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_interaction", {
    p_id: interactionId ? uuid.parse(interactionId) : (null as unknown as string),
    p_organization_id: orgId,
    p_type: v.type,
    p_occurred_on: v.occurred_on,
    p_subject: v.subject ?? "",
    p_summary: v.summary ?? "",
    p_contact_ids: v.contact_ids,
    p_complete_planned_visit_id: v.type === "physical_visit" ? (v.complete_planned_visit_id ?? undefined) : undefined,
  });
  if (error) return denied(error);
  refresh(orgId);
  revalidatePath("/i-dag");
  const completed = v.type === "physical_visit" && v.complete_planned_visit_id ? " Det planlagte besøg er markeret som gennemført." : "";
  return { ok: true, id: data, message: `${interactionTypeLabel[v.type]} er logget.${completed}` };
}

export async function deleteInteraction(orgId: string, interactionId: string): Promise<ActionResult> {
  await requireWriter();
  const res = await softDelete("interactions", uuid.parse(interactionId));
  if (res.ok) refresh(uuid.parse(orgId));
  return res;
}

// ---------------------------------------------------------------------------
// Planned visits
// ---------------------------------------------------------------------------
const planSchema = z.object({
  planned_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Vælg en dato"),
  note: z.string().trim().max(2000).optional().transform((v) => (v ? v : null)),
});

/** Plan a visit (new) or move an existing planned visit to another date. */
export async function planVisit(orgId: string, plannedVisitId: string | null, formData: FormData): Promise<ActionResult> {
  await requireWriter();
  uuid.parse(orgId);
  const parsed = planSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return { ok: false, errors: flattenErrors(parsed.error) };
  const supabase = await createClient();
  const { error } = plannedVisitId
    ? await supabase.from("planned_visits").update(parsed.data).eq("id", uuid.parse(plannedVisitId)).eq("organization_id", orgId)
    : await supabase.from("planned_visits").insert({ ...parsed.data, organization_id: orgId });
  if (error) return denied(error);
  refresh(orgId);
  revalidatePath("/i-dag");
  return { ok: true, message: plannedVisitId ? "Besøget er flyttet." : "Besøget er planlagt." };
}

export async function cancelPlannedVisit(orgId: string, plannedVisitId: string): Promise<ActionResult> {
  await requireWriter();
  const supabase = await createClient();
  const { error } = await supabase
    .from("planned_visits")
    .update({ status: "cancelled" })
    .eq("id", uuid.parse(plannedVisitId))
    .eq("organization_id", uuid.parse(orgId));
  if (error) return denied(error);
  refresh(orgId);
  revalidatePath("/i-dag");
  return { ok: true, message: "Det planlagte besøg er aflyst." };
}

// ---------------------------------------------------------------------------
// Reminders
// ---------------------------------------------------------------------------
export async function saveTask(orgId: string, taskId: string | null, formData: FormData): Promise<ActionResult> {
  await requireWriter();
  uuid.parse(orgId);
  const parsed = taskSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return { ok: false, errors: flattenErrors(parsed.error) };
  const supabase = await createClient();
  const { error } = taskId
    ? await supabase.from("tasks").update(parsed.data).eq("id", uuid.parse(taskId)).eq("organization_id", orgId)
    : await supabase.from("tasks").insert({ ...parsed.data, organization_id: orgId });
  if (error) return denied(error);
  refresh(orgId);
  return { ok: true, message: "Påmindelsen er gemt." };
}

/** Marks a reminder done; optionally logs it on the timeline at the same time. */
export async function completeTask(orgId: string | null, taskId: string, logIt: boolean): Promise<ActionResult> {
  const user = await requireWriter();
  if (orgId) uuid.parse(orgId);
  const supabase = await createClient();
  const { data: task, error: readError } = await supabase
    .from("tasks")
    .select("id, type, note, contact_id, organization_id, completed_at")
    .eq("id", uuid.parse(taskId))
    .maybeSingle();
  if (readError || !task) return { ok: false, message: "Påmindelsen findes ikke." };

  let interactionId: string | null = null;
  // A private reminder has no customer, so there is no timeline to log it on.
  if (logIt && task.organization_id) {
    const type = taskToInteraction[task.type];
    const { data, error } = await supabase.rpc("save_interaction", {
      p_id: null as unknown as string,
      p_organization_id: task.organization_id as string,
      p_type: type,
      p_occurred_on: toDanishIsoDate(),
      p_subject: taskTypeLabel[task.type],
      p_summary: task.note,
      p_contact_ids: task.contact_id ? [task.contact_id] : [],
    });
    if (error) return denied(error);
    interactionId = data;
  }
  const { error } = await supabase
    .from("tasks")
    .update({ completed_at: new Date().toISOString(), completed_by: user.id, completed_interaction_id: interactionId })
    .eq("id", task.id);
  if (error) return denied(error);
  if (task.organization_id) refresh(task.organization_id);
  else revalidatePath("/i-dag");
  return { ok: true, message: logIt && interactionId ? `Udført og logget som ${interactionTypeLabel[taskToInteraction[task.type]]}.` : "Påmindelsen er udført." };
}

export async function reopenTask(orgId: string, taskId: string): Promise<ActionResult> {
  await requireWriter();
  const supabase = await createClient();
  const { error } = await supabase
    .from("tasks")
    .update({ completed_at: null, completed_by: null, completed_interaction_id: null })
    .eq("id", uuid.parse(taskId));
  if (error) return denied(error);
  refresh(uuid.parse(orgId));
  return { ok: true };
}

export async function deleteTask(orgId: string, taskId: string): Promise<ActionResult> {
  await requireWriter();
  const res = await softDelete("tasks", uuid.parse(taskId));
  if (res.ok) refresh(uuid.parse(orgId));
  return res;
}

// ---------------------------------------------------------------------------
// Documents and e-mail files
//
// Files go straight from the browser to private storage (Vercel limits request
// bodies to 4.5 MB). Flow: prepareUpload → browser uploads → finalizeUpload,
// which checks the real content and reads e-mail files.
// ---------------------------------------------------------------------------
const prepareSchema = z.object({
  fileName: z.string().min(1).max(255),
  size: z.number().int().positive(),
  category: z.enum(["agreement", "quote", "email", "other"]),
  interactionId: z.uuid().nullable(),
});

export async function prepareUpload(
  orgId: string,
  input: unknown,
): Promise<ActionResult & { documentId?: string; path?: string; token?: string }> {
  await requireWriter();
  uuid.parse(orgId);
  const p = prepareSchema.safeParse(input);
  if (!p.success) return { ok: false, message: "Ugyldig fil." };
  const fileName = safeFileName(p.data.fileName);
  const ext = extensionOf(fileName);
  if (!allowedExtensions[ext]) {
    return { ok: false, message: `${fileName}: filtypen .${ext || "?"} er ikke tilladt. Tilladt er PDF, Office-filer, billeder, .msg og .eml.` };
  }
  const maxMb = await getMaxFileSizeMb();
  if (p.data.size > maxMb * 1024 * 1024) return { ok: false, message: `${fileName} er større end ${maxMb} MB.` };

  const documentId = randomUUID();
  const path = `${orgId}/${documentId}/${storageKey(fileName)}`;
  const supabase = await createClient();
  const { error } = await supabase.from("documents").insert({
    id: documentId,
    organization_id: orgId,
    interaction_id: p.data.interactionId,
    category: isEmailFile(fileName) ? "email" : p.data.category,
    file_name: fileName,
    storage_path: path,
    mime_type: allowedExtensions[ext].mime,
    size_bytes: p.data.size,
    upload_status: "pending",
  });
  if (error) return denied(error);
  const { data, error: urlError } = await supabase.storage.from("documents").createSignedUploadUrl(path);
  if (urlError || !data) return { ok: false, message: "Kunne ikke klargøre upload." };
  return { ok: true, documentId, path: data.path, token: data.token };
}

export async function finalizeUpload(orgId: string, documentId: string): Promise<ActionResult & { emailNote?: string }> {
  await requireWriter();
  uuid.parse(orgId);
  const supabase = await createClient();
  const { data: doc } = await supabase
    .from("documents")
    .select("id, file_name, storage_path, interaction_id, upload_status")
    .eq("id", uuid.parse(documentId))
    .maybeSingle();
  if (!doc || doc.upload_status !== "pending") return { ok: false, message: "Filen findes ikke." };

  const reject = async (message: string) => {
    await supabase.storage.from("documents").remove([doc.storage_path]);
    await supabase.rpc("soft_delete_record", { p_table: "documents", p_id: doc.id });
    return { ok: false, message };
  };

  const { data: blob, error } = await supabase.storage.from("documents").download(doc.storage_path);
  if (error || !blob) return reject(`${doc.file_name} blev ikke modtaget. Prøv igen.`);
  const buffer = await blob.arrayBuffer();
  const maxMb = await getMaxFileSizeMb();
  if (buffer.byteLength > maxMb * 1024 * 1024) return reject(`${doc.file_name} er større end ${maxMb} MB.`);
  if (!contentMatchesExtension(doc.file_name, new Uint8Array(buffer.slice(0, 4096)))) {
    return reject(`${doc.file_name}: indholdet passer ikke til filtypen, så filen er afvist.`);
  }

  const sha256 = createHash("sha256").update(Buffer.from(buffer)).digest("hex");
  const { error: updateError } = await supabase
    .from("documents")
    .update({ upload_status: "ready", sha256, size_bytes: buffer.byteLength })
    .eq("id", doc.id);
  if (updateError) return denied(updateError);

  let emailNote: string | undefined;
  if (isEmailFile(doc.file_name) && !doc.interaction_id) {
    try {
      const mail = await parseEmailFile(doc.file_name, buffer);
      const { error: mailError } = await supabase.rpc("create_email_interaction", {
        p_document_id: doc.id,
        p_sent_on: mail.sentAt ? toDanishIsoDate(mail.sentAt) : toDanishIsoDate(),
        p_sent_at: mail.sentAt ? mail.sentAt.toISOString() : (null as unknown as string),
        p_subject: mail.subject ?? doc.file_name,
        p_from: mail.from ?? "",
        p_to: mail.to ?? "",
        p_cc: mail.cc ?? "",
        p_body: mail.body,
        p_addresses: mail.addresses,
      });
      if (mailError) throw mailError;
      emailNote = `E-mailen "${mail.subject ?? doc.file_name}" er lagt på tidslinjen.`;
      if (mail.attachmentNames.length) {
        emailNote += ` Den har ${mail.attachmentNames.length} vedhæftning(er), som kun findes i den gemte originalfil.`;
      }
    } catch {
      emailNote = `${doc.file_name} kunne ikke læses som e-mail. Filen er gemt som almindeligt dokument.`;
    }
  }

  refresh(orgId);
  return { ok: true, emailNote };
}

/** A download link that works for 60 seconds. */
export async function getDownloadUrl(documentId: string): Promise<ActionResult & { url?: string }> {
  await getCurrentUser(); // read-only users may download too; the database checks access again
  const supabase = await createClient();
  const { data: doc } = await supabase
    .from("documents")
    .select("storage_path, file_name")
    .eq("id", uuid.parse(documentId))
    .eq("upload_status", "ready")
    .maybeSingle();
  if (!doc) return { ok: false, message: "Filen findes ikke." };
  const { data, error } = await supabase.storage.from("documents").createSignedUrl(doc.storage_path, 60, { download: doc.file_name });
  if (error || !data) return { ok: false, message: "Kunne ikke hente filen." };
  return { ok: true, url: data.signedUrl };
}

export async function deleteDocument(orgId: string, documentId: string): Promise<ActionResult> {
  await requireWriter();
  const res = await softDelete("documents", uuid.parse(documentId));
  if (res.ok) refresh(uuid.parse(orgId));
  return res;
}

// ---------------------------------------------------------------------------
// GDPR: contact persons
// ---------------------------------------------------------------------------
/** What is linked to a person, so the user can review free text before anonymising. */
export async function contactFootprint(contactId: string): Promise<{
  interactions: { id: string; type: string; occurred_on: string; subject: string | null }[];
  tasks: number;
  salesCases: number;
}> {
  await requireWriter();
  const supabase = await createClient();
  const id = uuid.parse(contactId);
  const { data: links } = await supabase.from("interaction_contacts").select("interaction_id").eq("contact_id", id);
  const ids = (links ?? []).map((l) => l.interaction_id);
  const [inter, tasks, sales] = await Promise.all([
    ids.length
      ? supabase.from("interactions").select("id, type, occurred_on, subject").in("id", ids).order("occurred_on", { ascending: false })
      : Promise.resolve({ data: [] as { id: string; type: string; occurred_on: string; subject: string | null }[] }),
    supabase.from("tasks").select("id", { count: "exact", head: true }).eq("contact_id", id),
    supabase.from("sales_cases").select("id", { count: "exact", head: true }).eq("contact_id", id),
  ]);
  return { interactions: inter.data ?? [], tasks: tasks.count ?? 0, salesCases: sales.count ?? 0 };
}

export async function anonymizeContact(orgId: string, contactId: string): Promise<ActionResult> {
  await requireWriter();
  const supabase = await createClient();
  const { error } = await supabase.rpc("anonymize_contact", { p_contact_id: uuid.parse(contactId) });
  if (error) return denied(error);
  refresh(uuid.parse(orgId));
  return { ok: true, message: "Kontaktpersonen er anonymiseret." };
}

export async function deleteContactPermanently(orgId: string, contactId: string): Promise<ActionResult> {
  await requireWriter();
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_contact_permanently", { p_contact_id: uuid.parse(contactId) });
  if (error) return { ok: false, message: error.code === "42501" ? "Kun administratoren kan slette permanent." : "Kunne ikke slette." };
  refresh(uuid.parse(orgId));
  return { ok: true, message: "Kontaktpersonen er slettet permanent." };
}
