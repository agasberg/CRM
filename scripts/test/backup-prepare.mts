/** Test helper for scripts/test-backup-restore.sh: backup bucket + one test file. LOCAL ONLY. */
import { createClient } from "@supabase/supabase-js";

const s = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
await s.storage.createBucket("backups", { public: false });
const { data: org } = await s.from("organizations").select("id").limit(1).single();
const id = crypto.randomUUID();
const path = `${org!.id}/${id}/testfil.pdf`;
const body = Buffer.from("%PDF-1.4 backup-test " + new Date().toISOString());
const up = await s.storage.from("documents").upload(path, body, { upsert: true });
if (up.error) throw up.error;
const ins = await s.from("documents").insert({
  id, organization_id: org!.id, file_name: "testfil.pdf", storage_path: path, mime_type: "application/pdf", size_bytes: body.length, upload_status: "ready",
});
if (ins.error) throw ins.error;
