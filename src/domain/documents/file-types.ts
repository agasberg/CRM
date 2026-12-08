/**
 * Allowed file types for documents and how to recognise them.
 * The browser's own file type is not trusted: after upload the server reads
 * the first bytes of the file and checks they match the extension.
 */
import { formatNumber } from "@/lib/format";
import type { Locale } from "@/i18n/locales";

type Kind = "pdf" | "zip-office" | "ole" | "jpeg" | "png" | "gif" | "webp" | "heic" | "email-text" | "text";

export const allowedExtensions: Record<string, { kind: Kind; mime: string; label: string }> = {
  pdf: { kind: "pdf", mime: "application/pdf", label: "PDF" },
  docx: { kind: "zip-office", mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", label: "Word" },
  xlsx: { kind: "zip-office", mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", label: "Excel" },
  pptx: { kind: "zip-office", mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation", label: "PowerPoint" },
  doc: { kind: "ole", mime: "application/msword", label: "Word" },
  xls: { kind: "ole", mime: "application/vnd.ms-excel", label: "Excel" },
  ppt: { kind: "ole", mime: "application/vnd.ms-powerpoint", label: "PowerPoint" },
  msg: { kind: "ole", mime: "application/vnd.ms-outlook", label: "Outlook-mail" },
  eml: { kind: "email-text", mime: "message/rfc822", label: "E-mail" },
  jpg: { kind: "jpeg", mime: "image/jpeg", label: "Billede" },
  jpeg: { kind: "jpeg", mime: "image/jpeg", label: "Billede" },
  png: { kind: "png", mime: "image/png", label: "Billede" },
  gif: { kind: "gif", mime: "image/gif", label: "Billede" },
  webp: { kind: "webp", mime: "image/webp", label: "Billede" },
  heic: { kind: "heic", mime: "image/heic", label: "Billede" },
  txt: { kind: "text", mime: "text/plain", label: "Tekst" },
  csv: { kind: "text", mime: "text/csv", label: "CSV" },
};

export const ACCEPT_ATTRIBUTE = Object.keys(allowedExtensions).map((e) => `.${e}`).join(",");

export function extensionOf(fileName: string): string {
  const m = fileName.toLowerCase().match(/\.([a-z0-9]+)$/);
  return m ? m[1] : "";
}

export function isEmailFile(fileName: string): boolean {
  return ["msg", "eml"].includes(extensionOf(fileName));
}

/** Keeps a file name safe for storage paths and display. */
export function safeFileName(name: string): string {
  const cleaned = name
    .normalize("NFC")
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "_")
    .replace(/\s+/g, " ")
    .trim()
    .slice(-200);
  return cleaned || "fil";
}

/** ASCII-only key for the storage path (the real name is kept in the database). */
export function storageKey(name: string): string {
  const ext = extensionOf(name);
  const base = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/æ/g, "ae").replace(/Æ/g, "Ae").replace(/ø/g, "oe").replace(/Ø/g, "Oe").replace(/å/g, "aa").replace(/Å/g, "Aa")
    .replace(/\.[^.]+$/, "")
    .replace(/[^a-zA-Z0-9-_]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "fil";
  return ext ? `${base}.${ext}` : base;
}

const startsWith = (bytes: Uint8Array, sig: number[], offset = 0) => sig.every((b, i) => bytes[offset + i] === b);

/** True when the first bytes of the file match what the extension promises. */
export function contentMatchesExtension(fileName: string, head: Uint8Array): boolean {
  const def = allowedExtensions[extensionOf(fileName)];
  if (!def) return false;
  switch (def.kind) {
    case "pdf": return startsWith(head, [0x25, 0x50, 0x44, 0x46]); // %PDF
    case "zip-office": return startsWith(head, [0x50, 0x4b, 0x03, 0x04]); // PK..
    case "ole": return startsWith(head, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
    case "jpeg": return startsWith(head, [0xff, 0xd8, 0xff]);
    case "png": return startsWith(head, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case "gif": return startsWith(head, [0x47, 0x49, 0x46, 0x38]);
    case "webp": return startsWith(head, [0x52, 0x49, 0x46, 0x46]) && startsWith(head, [0x57, 0x45, 0x42, 0x50], 8);
    case "heic": return startsWith(head, [0x66, 0x74, 0x79, 0x70], 4); // ....ftyp
    case "text": return !head.includes(0);
    case "email-text": {
      if (head.includes(0)) return false;
      const text = new TextDecoder("latin1").decode(head);
      return /^(?:[\w-]+:.*\r?\n)/m.test(text) && /^(from|to|subject|date|received|return-path|message-id|mime-version):/im.test(text);
    }
  }
}

export function formatFileSize(bytes: number, locale: Locale = "da"): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} kB`;
  return `${formatNumber(Math.round(bytes / 1024 / 102.4) / 10, locale)} MB`;
}
