"use server";
import { revalidatePage } from "@/lib/revalidate";
import { z } from "zod";
import { requireWriter } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { organizationSchema } from "@/domain/organizations/schema";
import { importRowSchema } from "@/domain/import/rows";
import { issueText } from "@/domain/validation";
import { getRequestMessages } from "@/i18n/server";

/**
 * Server side of the import. The browser reads the file and builds the rows;
 * the server validates every row again before anything is saved (never trust
 * the browser), and the database checks everything a third time.
 *
 * Actions return { ok: false, message } instead of throwing, because Next.js
 * hides the text of thrown errors from the browser in production.
 */

export type Result<T> = ({ ok: true } & T) | { ok: false; message: string };

async function guard<T>(fn: () => Promise<Result<T>>): Promise<Result<T>> {
  try {
    return await fn();
  } catch (e) {
    const t = (await getRequestMessages()).importer.server;
    if (e instanceof z.ZodError) return { ok: false, message: t.invalidData };
    // redirect() from the auth check must not be swallowed
    if (e && typeof e === "object" && "digest" in e) throw e;
    return { ok: false, message: e instanceof Error ? e.message : t.unknown };
  }
}

const MAX_ROWS_PER_CALL = 250;

export type DuplicateCandidate = {
  row_index: number;
  organization_id: string;
  organization_name: string;
  match: "registration" | "name" | "similar";
  score: number;
};

const keySchema = z
  .array(
    z.object({
      i: z.number().int().min(0),
      name: z.string().max(200),
      country: z.string().regex(/^[A-Z]{2}$/),
      registration_number: z.string().max(30).nullable(),
    }),
  )
  .max(MAX_ROWS_PER_CALL);

/** Customers already in the CRM that look like rows in the file. */
export async function checkDuplicates(keys: unknown): Promise<Result<{ candidates: DuplicateCandidate[] }>> {
  return guard<{ candidates: DuplicateCandidate[] }>(async () => {
    await requireWriter();
    const t = (await getRequestMessages()).importer.server;
    const parsed = keySchema.parse(keys);
    if (parsed.length === 0) return { ok: true, candidates: [] };
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("find_duplicate_candidates", { p_rows: parsed });
    if (error) return { ok: false, message: t.duplicatesFailed };
    return { ok: true, candidates: (data ?? []) as DuplicateCandidate[] };
  });
}

const startSchema = z.object({
  fileName: z.string().min(1).max(255),
  sheetNames: z.array(z.string().max(100)).max(50),
  options: z.record(z.string(), z.unknown()),
});

export async function startImport(input: unknown): Promise<Result<{ batchId: string }>> {
  return guard<{ batchId: string }>(async () => {
    await requireWriter();
    const t = (await getRequestMessages()).importer.server;
    const { fileName, sheetNames, options } = startSchema.parse(input);
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("create_import_batch", {
      p_file_name: fileName,
      p_sheet_names: sheetNames,
      p_options: options as never,
    });
    if (error || !data) return { ok: false, message: t.startFailed };
    return { ok: true, batchId: data };
  });
}

/** Saves up to 250 rows in one database transaction. */
export async function importChunk(batchId: string, rows: unknown[]): Promise<Result<{ created: number }>> {
  return guard<{ created: number }>(async () => {
  await requireWriter();
  const m = await getRequestMessages();
  const t = m.importer.server;
  z.uuid().parse(batchId);
  if (!Array.isArray(rows) || rows.length > MAX_ROWS_PER_CALL) throw new Error(t.tooMany);

  const clean = rows.map((row, n) => {
    const base = organizationSchema.safeParse(row);
    const extra = importRowSchema.safeParse(row);
    if (!base.success || !extra.success) {
      const issue = base.error?.issues[0] ?? extra.error?.issues[0];
      throw new Error(t.rowInvalid(n + 1, issue ? issueText(m, issue.message) : t.unknown));
    }
    return {
      ...base.data,
      last_contact_on: extra.data.last_contact_on,
      last_contact_type: extra.data.last_contact_type,
      comment: extra.data.comment,
    };
  });

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("import_organization_rows", { p_batch_id: batchId, p_rows: clean as never });
  if (error) {
    if (error.code === "23505") {
      return { ok: false, message: t.alreadyExists };
    }
    return { ok: false, message: t.saveFailed(error.message) };
  }
  return { ok: true, created: data ?? 0 };
  });
}

const reportSchema = z
  .array(z.object({ sheet: z.string().max(100), row: z.number().int(), name: z.string().max(200), reason: z.string().max(1000) }))
  .max(20000);

export async function finishImport(batchId: string, skipped: number, report: unknown): Promise<Result<object>> {
  return guard<object>(async () => {
  await requireWriter();
  z.uuid().parse(batchId);
  const supabase = await createClient();
  const { error } = await supabase.rpc("finish_import_batch", {
    p_batch_id: batchId,
    p_skipped: z.number().int().min(0).parse(skipped),
    p_error_report: reportSchema.parse(report) as never,
  });
  if (error) return { ok: false, message: (await getRequestMessages()).importer.server.finishFailed };
  revalidatePage("/kunder");
  revalidatePage("/import");
  return { ok: true };
  });
}

export type RollbackResult = {
  rolled_back: boolean;
  organizations_removed?: number;
  changed: { id: string; name: string }[];
  message?: string;
};

/** Undo an import. Without force, customers changed after the import are listed instead. */
export async function rollbackImport(batchId: string, force: boolean): Promise<RollbackResult> {
  await requireWriter();
  z.uuid().parse(batchId);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("rollback_import", { p_batch_id: batchId, p_force: force });
  if (error) {
    const t = (await getRequestMessages()).importer.server;
    return {
      rolled_back: false,
      changed: [],
      message: error.code === "42501" ? t.rollbackDenied : t.rollbackFailed,
    };
  }
  revalidatePage("/kunder");
  revalidatePage("/import");
  return data as unknown as RollbackResult;
}
