/**
 * Shared helpers for backup, restore and maintenance scripts.
 * Encryption: AES-256-GCM with a key derived from BACKUP_ENCRYPTION_KEY (scrypt).
 * File layout: "CRMBAK1" | salt (16) | iv (12) | ciphertext | auth tag (16).
 */
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";
import { S3Client } from "@aws-sdk/client-s3";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });

export const MAGIC = Buffer.from("CRMBAK1");

export function env(name: string, fallback?: string): string {
  const v = process.env[name] ?? fallback;
  if (v === undefined || v === "") {
    console.error(`Mangler miljøvariablen ${name}. Se .env.example og docs/drift.md.`);
    process.exit(1);
  }
  return v;
}

function key(passphrase: string, salt: Buffer) {
  if (passphrase.length < 20) {
    console.error("BACKUP_ENCRYPTION_KEY skal være mindst 20 tegn.");
    process.exit(1);
  }
  return scryptSync(passphrase, salt, 32, { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
}

export function encrypt(data: Buffer, passphrase: string): Buffer {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(passphrase, salt), iv);
  const body = Buffer.concat([cipher.update(data), cipher.final()]);
  return Buffer.concat([MAGIC, salt, iv, body, cipher.getAuthTag()]);
}

export function decrypt(file: Buffer, passphrase: string): Buffer {
  if (!file.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error("Filen er ikke en CRM-backup.");
  const salt = file.subarray(7, 23);
  const iv = file.subarray(23, 35);
  const tag = file.subarray(file.length - 16);
  const body = file.subarray(35, file.length - 16);
  const decipher = createDecipheriv("aes-256-gcm", key(passphrase, salt), iv);
  decipher.setAuthTag(tag);
  try {
    return Buffer.concat([decipher.update(body), decipher.final()]);
  } catch {
    throw new Error("Kunne ikke dekryptere: forkert BACKUP_ENCRYPTION_KEY, eller filen er beskadiget.");
  }
}

/** Any S3-compatible storage (Hetzner, Backblaze B2, Scaleway, AWS, MinIO, Supabase S3 ...). */
export function s3() {
  return new S3Client({
    endpoint: env("BACKUP_S3_ENDPOINT"),
    region: env("BACKUP_S3_REGION", "eu-central-1"),
    forcePathStyle: true,
    credentials: { accessKeyId: env("BACKUP_S3_ACCESS_KEY_ID"), secretAccessKey: env("BACKUP_S3_SECRET_ACCESS_KEY") },
  });
}

/** Splits a command like "docker run --rm postgres:17 pg_dump" into program + args. */
export function command(cmd: string): [string, string[]] {
  const parts = cmd.trim().split(/\s+/);
  return [parts[0], parts.slice(1)];
}

export const BUCKET = "documents";
