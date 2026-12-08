"use client";
import { createClient } from "@/lib/supabase/browser";
import { finalizeUpload, prepareUpload } from "@/app/[lang]/(app)/kunder/[id]/actions";
import type { Messages } from "@/i18n/messages";

type Category = "agreement" | "quote" | "email" | "other";

/**
 * Uploads files: the server reserves a place, the browser sends the file
 * directly to private storage, and the server then checks the content
 * (and reads e-mail files). Returns one message per file.
 */
export async function uploadFiles(
  orgId: string,
  files: File[],
  opts: { category: Category; interactionId?: string | null },
  t: Messages["card"]["documents"],
): Promise<{ ok: boolean; message: string }[]> {
  const supabase = createClient();
  const results: { ok: boolean; message: string }[] = [];
  for (const file of files) {
    const prep = await prepareUpload(orgId, {
      fileName: file.name,
      size: file.size,
      category: opts.category,
      interactionId: opts.interactionId ?? null,
    });
    if (!prep.ok || !prep.path || !prep.token || !prep.documentId) {
      results.push({ ok: false, message: prep.message ?? t.uploadFailed(file.name) });
      continue;
    }
    const { error } = await supabase.storage.from("documents").uploadToSignedUrl(prep.path, prep.token, file, {
      contentType: file.type || "application/octet-stream",
    });
    if (error) {
      results.push({ ok: false, message: t.uploadRetry(file.name) });
      continue;
    }
    const done = await finalizeUpload(orgId, prep.documentId);
    results.push({ ok: done.ok, message: done.ok ? (done.emailNote ?? t.saved(file.name)) : (done.message ?? t.rejected(file.name)) });
  }
  return results;
}
