/**
 * Nightly backup: database + all uploaded files → one encrypted file in
 * S3-compatible storage at another provider (e.g. Hetzner or Backblaze in the EU).
 *
 *   npm run backup
 *
 * Environment (see .env.example):
 *   DATABASE_URL                 direct Postgres connection (Supabase → Settings → Database)
 *   NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY   to download the files
 *   BACKUP_S3_ENDPOINT, BACKUP_S3_REGION, BACKUP_S3_BUCKET,
 *   BACKUP_S3_ACCESS_KEY_ID, BACKUP_S3_SECRET_ACCESS_KEY
 *   BACKUP_ENCRYPTION_KEY        long passphrase – keep a copy outside the system!
 *   BACKUP_RETENTION_DAYS        default 35
 *   PG_DUMP                      default "pg_dump" (must be version 17 or newer)
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DeleteObjectsCommand, ListObjectsV2Command, PutObjectCommand } from "@aws-sdk/client-s3";
import { createClient } from "@supabase/supabase-js";
import { BUCKET, command, encrypt, env, s3 } from "./lib/backup-common.mts";

const started = new Date();
const stamp = started.toISOString().replace(/[:.]/g, "-").slice(0, 19);
const work = mkdtempSync(path.join(tmpdir(), "crm-backup-"));
const dir = path.join(work, `crm-backup-${stamp}`);
mkdirSync(path.join(dir, "files"), { recursive: true });

try {
  // 1. Database: data of the app (public) + logins (auth), and the schema for reference.
  const [pgDump, pgArgs] = command(env("PG_DUMP", "pg_dump"));
  const db = env("DATABASE_URL");
  const dataSql = execFileSync(pgDump, [...pgArgs, db, "--data-only", "--no-owner", "--no-privileges",
    // NB: with --table, pg_dump ignores --schema, so the app tables are listed as a pattern too.
    "--table=public.*", "--table=auth.users", "--table=auth.identities", "--table=auth.mfa_factors",
    "--exclude-table-data=public.settings"], { maxBuffer: 2 ** 31 });
  // Triggers must not fire while restoring (they would create duplicates / log entries).
  writeFileSync(path.join(dir, "data.sql"), Buffer.concat([Buffer.from("SET session_replication_role = replica;\n"), dataSql]));
  const settingsSql = execFileSync(pgDump, [...pgArgs, db, "--data-only", "--no-owner", "--column-inserts", "--table=public.settings"], { maxBuffer: 2 ** 24 });
  writeFileSync(path.join(dir, "settings.sql"), Buffer.concat([Buffer.from("SET session_replication_role = replica;\n"), settingsSql]));
  const schemaSql = execFileSync(pgDump, [...pgArgs, db, "--schema-only", "--no-owner", "--no-privileges", "--schema=public"], { maxBuffer: 2 ** 28 });
  writeFileSync(path.join(dir, "schema-public.sql"), schemaSql);

  // 2. Files from private storage.
  const supabase = createClient(env("NEXT_PUBLIC_SUPABASE_URL"), env("SUPABASE_SECRET_KEY"), { auth: { persistSession: false } });
  const files: { path: string; size: number; sha256: string }[] = [];
  async function walk(prefix: string) {
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await supabase.storage.from(BUCKET).list(prefix, { limit: 1000, offset });
      if (error) throw new Error(`Kunne ikke liste filer: ${error.message}`);
      for (const entry of data ?? []) {
        const full = prefix ? `${prefix}/${entry.name}` : entry.name;
        if (entry.id === null) {
          await walk(full); // folder
        } else {
          const { data: blob, error: dlError } = await supabase.storage.from(BUCKET).download(full);
          if (dlError || !blob) throw new Error(`Kunne ikke hente ${full}: ${dlError?.message}`);
          const buf = Buffer.from(await blob.arrayBuffer());
          mkdirSync(path.join(dir, "files", path.dirname(full)), { recursive: true });
          writeFileSync(path.join(dir, "files", full), buf);
          files.push({ path: full, size: buf.length, sha256: createHash("sha256").update(buf).digest("hex") });
        }
      }
      if (!data || data.length < 1000) break;
    }
  }
  await walk("");

  // 3. Manifest, archive, encryption.
  const manifest = {
    created_at: started.toISOString(),
    database_bytes: dataSql.length,
    files: files.length,
    file_bytes: files.reduce((s, f) => s + f.size, 0),
    file_list: files,
  };
  writeFileSync(path.join(dir, "manifest.json"), JSON.stringify(manifest, null, 2));
  const tarFile = path.join(work, "backup.tar.gz");
  execFileSync("tar", ["-czf", tarFile, "-C", work, path.basename(dir)]);
  const encrypted = encrypt(readFileSync(tarFile), env("BACKUP_ENCRYPTION_KEY"));

  // 4. Upload, then remove backups older than the retention period.
  const client = s3();
  const bucket = env("BACKUP_S3_BUCKET");
  const objectKey = `crm-backup-${stamp}.tar.gz.enc`;
  await client.send(new PutObjectCommand({ Bucket: bucket, Key: objectKey, Body: encrypted, ContentType: "application/octet-stream" }));
  await client.send(new PutObjectCommand({
    Bucket: bucket, Key: `crm-backup-${stamp}.manifest.json`, ContentType: "application/json",
    Body: JSON.stringify({ ...manifest, file_list: undefined, encrypted_bytes: encrypted.length }, null, 2),
  }));

  const retentionDays = Number(env("BACKUP_RETENTION_DAYS", "35"));
  const cutoff = Date.now() - retentionDays * 86400000;
  const listed = await client.send(new ListObjectsV2Command({ Bucket: bucket, Prefix: "crm-backup-" }));
  const old = (listed.Contents ?? []).filter((o) => o.LastModified && o.LastModified.getTime() < cutoff && o.Key);
  if (old.length) {
    await client.send(new DeleteObjectsCommand({ Bucket: bucket, Delete: { Objects: old.map((o) => ({ Key: o.Key! })) } }));
  }

  console.log(`Backup gemt: ${objectKey} (${(encrypted.length / 1024 / 1024).toFixed(1)} MB, ${files.length} filer). ${old.length} gamle backups slettet.`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
