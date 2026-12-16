/**
 * Restore a backup into an EMPTY database (a new Supabase project where
 * `supabase db push` has created the tables), and upload the files again.
 *
 *   npm run restore -- --list                         show available backups
 *   npm run restore -- --key crm-backup-…tar.gz.enc   restore from S3
 *   npm run restore -- --file ./backup.tar.gz.enc     restore from a downloaded file
 *
 * Target: DATABASE_URL + NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SECRET_KEY of the
 * NEW project. Refuses to run if the target already has customers (use --force
 * only if you are sure). Step-by-step guide: docs/drift.md.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";
import { GetObjectCommand, ListObjectsV2Command } from "@aws-sdk/client-s3";
import { createClient } from "@supabase/supabase-js";
import pg from "pg";
import { BUCKET, command, decrypt, env, s3 } from "./lib/backup-common.mts";

const { values } = parseArgs({
  options: { list: { type: "boolean" }, key: { type: "string" }, file: { type: "string" }, force: { type: "boolean" } },
});

if (values.list) {
  const out = await s3().send(new ListObjectsV2Command({ Bucket: env("BACKUP_S3_BUCKET"), Prefix: "crm-backup-" }));
  for (const o of (out.Contents ?? []).filter((x) => x.Key?.endsWith(".enc")).sort((a, b) => (a.Key! < b.Key! ? 1 : -1))) {
    console.log(`${o.Key}  ${((o.Size ?? 0) / 1024 / 1024).toFixed(1)} MB`);
  }
  process.exit(0);
}
if (!values.key && !values.file) {
  console.error("Angiv --key <navn på backup> eller --file <sti>. Brug --list for at se backups.");
  process.exit(1);
}

const work = mkdtempSync(path.join(tmpdir(), "crm-restore-"));
try {
  // 1. Fetch and decrypt.
  let encrypted: Buffer;
  if (values.file) {
    encrypted = readFileSync(values.file);
  } else {
    const obj = await s3().send(new GetObjectCommand({ Bucket: env("BACKUP_S3_BUCKET"), Key: values.key }));
    encrypted = Buffer.from(await obj.Body!.transformToByteArray());
  }
  const tarFile = path.join(work, "backup.tar.gz");
  writeFileSync(tarFile, decrypt(encrypted, env("BACKUP_ENCRYPTION_KEY")));
  execFileSync("tar", ["-xzf", tarFile, "-C", work]);
  const dir = path.join(work, readdirSync(work).find((n) => n.startsWith("crm-backup-"))!);
  const manifest = JSON.parse(readFileSync(path.join(dir, "manifest.json"), "utf8"));
  console.log(`Backup fra ${manifest.created_at}: ${manifest.files} filer.`);

  // 2. Safety check: target must be empty.
  const db = env("DATABASE_URL");
  const client = new pg.Client({ connectionString: db });
  await client.connect();
  const { rows } = await client.query("select count(*)::int n from public.organizations");
  await client.end();
  if (rows[0].n > 0 && !values.force) {
    console.error(`Måldatabasen har allerede ${rows[0].n} kunder. Gendan i et nyt, tomt projekt (eller brug --force, hvis du er sikker).`);
    process.exit(1);
  }

  // 3. Database. The default settings row and users created by migrations are replaced.
  const [psql, psqlArgs] = command(env("PSQL", "psql"));
  const prelude = path.join(dir, "prelude.sql");
  writeFileSync(prelude, [
    "SET session_replication_role = replica;",
    "SET client_min_messages = warning;",
    // Empty every app table, also rows that migrations put in (e.g. the example competitors).
    "do $$ begin execute (select 'truncate ' || string_agg(format('public.%I', tablename), ', ') || ' cascade'",
    "  from pg_tables where schemaname = 'public' and tablename <> 'settings'); end $$;",
    "delete from auth.mfa_factors; delete from auth.identities; delete from auth.users;",
    "delete from public.settings;",
  ].join("\n"));
  for (const f of ["prelude.sql", "data.sql", "settings.sql"]) {
    execFileSync(psql, [...psqlArgs, db, "-v", "ON_ERROR_STOP=1", "-q", "-f", path.join(dir, f)], { stdio: ["ignore", "ignore", "inherit"] });
  }
  console.log("Database gendannet.");

  // 4. Files.
  const supabase = createClient(env("NEXT_PUBLIC_SUPABASE_URL"), env("SUPABASE_SECRET_KEY"), { auth: { persistSession: false } });
  let uploaded = 0;
  for (const f of manifest.file_list as { path: string; sha256: string }[]) {
    const local = path.join(dir, "files", f.path);
    if (!existsSync(local)) throw new Error(`Filen mangler i backuppen: ${f.path}`);
    const buf = readFileSync(local);
    if (createHash("sha256").update(buf).digest("hex") !== f.sha256) throw new Error(`Kontrolsum passer ikke: ${f.path}`);
    const { error } = await supabase.storage.from(BUCKET).upload(f.path, buf, { upsert: true, contentType: "application/octet-stream" });
    if (error) throw new Error(`Kunne ikke uploade ${f.path}: ${error.message}`);
    uploaded++;
  }
  console.log(`${uploaded} filer gendannet. Gendannelsen er færdig.`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
