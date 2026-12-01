"use client";
import { createClient } from "@/lib/supabase/browser";
import { finalizeUpload, prepareUpload } from "@/app/(app)/kunder/[id]/actions";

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
      results.push({ ok: false, message: prep.message ?? `${file.name} kunne ikke uploades.` });
      continue;
    }
    const { error } = await supabase.storage.from("documents").uploadToSignedUrl(prep.path, prep.token, file, {
      contentType: file.type || "application/octet-stream",
    });
    if (error) {
      results.push({ ok: false, message: `${file.name} kunne ikke uploades. Prøv igen.` });
      continue;
    }
    const done = await finalizeUpload(orgId, prep.documentId);
    results.push({ ok: done.ok, message: done.ok ? (done.emailNote ?? `${file.name} er gemt.`) : (done.message ?? `${file.name} blev afvist.`) });
  }
  return results;
}
