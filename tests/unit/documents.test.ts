/** File types, e-mail parsing and validation for contacts, interactions and reminders. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { contentMatchesExtension, extensionOf, safeFileName, storageKey } from "@/domain/documents/file-types";
import { contactSchema } from "@/domain/contacts/schema";
import { interactionSchema } from "@/domain/interactions/schema";
import { taskSchema } from "@/domain/tasks/schema";

vi.mock("server-only", () => ({}));
const fixture = (name: string) => readFileSync(path.join(__dirname, "../fixtures", name));
const bytes = (...b: number[]) => new Uint8Array([...b, ...new Array(16).fill(0x20)]);

describe("file types", () => {
  it("accepts files whose content matches the extension", () => {
    expect(contentMatchesExtension("tilbud.pdf", bytes(0x25, 0x50, 0x44, 0x46))).toBe(true);
    expect(contentMatchesExtension("aftale.docx", bytes(0x50, 0x4b, 0x03, 0x04))).toBe(true);
    expect(contentMatchesExtension("mail.msg", new Uint8Array(fixture("eksempel.msg").subarray(0, 64)))).toBe(true);
    expect(contentMatchesExtension("mail.eml", new Uint8Array(fixture("eksempel.eml").subarray(0, 512)))).toBe(true);
    expect(contentMatchesExtension("foto.JPG", bytes(0xff, 0xd8, 0xff, 0xe0))).toBe(true);
  });

  it("rejects disguised or unknown files", () => {
    expect(contentMatchesExtension("tilbud.pdf", bytes(0x4d, 0x5a))).toBe(false); // a program renamed to .pdf
    expect(contentMatchesExtension("virus.exe", bytes(0x4d, 0x5a))).toBe(false);
    expect(contentMatchesExtension("mail.eml", new TextEncoder().encode("bare noget tekst uden headers"))).toBe(false);
    expect(contentMatchesExtension("noter.txt", new Uint8Array([0x41, 0x00, 0x42]))).toBe(false);
  });

  it("cleans file names", () => {
    expect(extensionOf("Tilbud 2026.PDF")).toBe("pdf");
    expect(safeFileName("../../etc/passwd")).toBe(".._.._etc_passwd");
    expect(storageKey("Rammeaftale Ærø & Søn.pdf")).toBe("Rammeaftale-Aeroe-Soen.pdf");
  });
});

describe("e-mail files", () => {
  it("reads an Outlook .msg file", async () => {
    const { parseEmailFile } = await import("@/domain/documents/email");
    const buf = fixture("eksempel.msg");
    const e = await parseEmailFile("eksempel.msg", buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
    expect(e.subject).toBe("Tilbud på fyrretræ – uge 49");
    expect(e.from).toBe("Peter Jansen <peter.jansen@houtbouw-noord.example>");
    expect(e.to).toBe("Demo Salgschef <salgschef@firma.example>");
    expect(e.cc).toBe("Indkøb <inkoop@houtbouw-noord.example>");
    expect(e.sentAt?.toISOString()).toBe("2026-11-24T09:30:00.000Z");
    expect(e.body).toMatch(/^Hej Peter\n\nTak for et godt møde/);
    expect(e.addresses).toContain("inkoop@houtbouw-noord.example");
  });

  it("reads a standard .eml file", async () => {
    const { parseEmailFile } = await import("@/domain/documents/email");
    const buf = fixture("eksempel.eml");
    const e = await parseEmailFile("eksempel.eml", buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
    expect(e.subject).toBe("Tilbud på fyrretræ – uge 49");
    expect(e.from).toBe("Peter Jansen <peter.jansen@houtbouw-noord.example>");
    expect(e.sentAt?.toISOString()).toBe("2026-11-24T09:30:00.000Z");
    expect(e.addresses).toEqual(["peter.jansen@houtbouw-noord.example", "salgschef@firma.example", "inkoop@houtbouw-noord.example"]);
  });

  it("turns HTML-only mail into plain text (never shown as HTML)", async () => {
    const { htmlToText } = await import("@/domain/documents/email");
    expect(htmlToText('<p>Hej&nbsp;Anne</p><script>alert(1)</script><ul><li>Fyr</li><li>Gran</li></ul><img src=x onerror="x()">'))
      .toBe("Hej Anne\n• Fyr\n• Gran");
  });

  it("fails clearly on files that are not e-mails", async () => {
    const { parseEmailFile } = await import("@/domain/documents/email");
    await expect(parseEmailFile("x.msg", new TextEncoder().encode("not an outlook file").buffer)).rejects.toThrow();
  });
});

describe("validation", () => {
  it("contact: name required, e-mail checked, checkboxes read", () => {
    expect(contactSchema.safeParse({ full_name: " " }).success).toBe(false);
    expect(contactSchema.safeParse({ full_name: "Anne", email: "forkert" }).success).toBe(false);
    expect(contactSchema.parse({ full_name: "Anne", email: "Anne@Firma.dk", is_primary: "on", buying_role: "" })).toMatchObject({
      email: "anne@firma.dk", is_primary: true, has_left: false, buying_role: null,
    });
  });

  it("interaction: a note needs text, contacts must be ids", () => {
    expect(interactionSchema.safeParse({ type: "note", occurred_on: "2026-12-01" }).success).toBe(false);
    expect(interactionSchema.safeParse({ type: "phone", occurred_on: "2026-12-01" }).success).toBe(true);
    expect(interactionSchema.safeParse({ type: "phone", occurred_on: "2026-12-01", contact_ids: ["x"] }).success).toBe(false);
    expect(interactionSchema.parse({ type: "phone", occurred_on: "2026-12-01", contact_ids: "6f1c1b7e-7a4c-4b8e-9d1a-2f3e4d5c6b7a" }).contact_ids)
      .toEqual(["6f1c1b7e-7a4c-4b8e-9d1a-2f3e4d5c6b7a"]);
  });

  it("reminder: date and text required, time optional", () => {
    expect(taskSchema.safeParse({ type: "call", due_on: "2026-12-01", note: "" }).success).toBe(false);
    expect(taskSchema.safeParse({ type: "call", due_on: "2026-12-01", note: "Ring", due_time: "25:00" }).success).toBe(false);
    expect(taskSchema.parse({ type: "quote", due_on: "2026-12-01", note: "Send tilbud", due_time: "", contact_id: "" }))
      .toMatchObject({ due_time: null, contact_id: null });
  });
});
