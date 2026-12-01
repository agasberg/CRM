import "server-only";
/**
 * Reads Outlook (.msg) and standard (.eml) e-mail files.
 * Only text is kept: HTML is converted to plain text and never shown as HTML,
 * which protects against harmful content in e-mails.
 */
import MsgReader from "@kenjiuno/msgreader";
import PostalMime from "postal-mime";

export type ParsedEmail = {
  subject: string | null;
  from: string | null;
  to: string | null;
  cc: string | null;
  sentAt: Date | null;
  body: string;
  /** All e-mail addresses in from/to/cc (used to link the customer's contacts). */
  addresses: string[];
  attachmentNames: string[];
};

/** Turns e-mail HTML into readable plain text. */
export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style|head)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|tr|li|h[1-6]|table|blockquote)>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const person = (name?: string | null, email?: string | null) => {
  const n = (name ?? "").trim();
  const e = (email ?? "").trim();
  if (n && e && n.toLowerCase() !== e.toLowerCase()) return `${n} <${e}>`;
  return e || n || "";
};

function cleanBody(text: string): string {
  return text.replace(/\r\n/g, "\n").replace(/\u0000/g, "").trim();
}

export async function parseEmailFile(fileName: string, data: ArrayBuffer): Promise<ParsedEmail> {
  if (fileName.toLowerCase().endsWith(".msg")) {
    const reader = new MsgReader(data);
    const d = reader.getFileData();
    if (d.error) throw new Error(d.error);
    const recipients = d.recipients ?? [];
    const list = (type: "to" | "cc") =>
      recipients.filter((r) => (r.recipType ?? "to") === type).map((r) => person(r.name, r.smtpAddress || r.email)).filter(Boolean).join(", ") || null;
    const sent = d.clientSubmitTime || d.messageDeliveryTime || d.creationTime;
    const fromEmail = d.senderSmtpAddress || d.senderEmail || "";
    const body = d.body ? cleanBody(d.body) : d.bodyHtml ? htmlToText(d.bodyHtml) : "";
    return {
      subject: d.subject?.trim() || null,
      from: person(d.senderName, fromEmail) || null,
      to: list("to"),
      cc: list("cc"),
      sentAt: sent && !Number.isNaN(new Date(sent).getTime()) ? new Date(sent) : null,
      body,
      addresses: [fromEmail, ...recipients.map((r) => r.smtpAddress || r.email || "")].filter((a) => a.includes("@")),
      attachmentNames: (d.attachments ?? []).map((a) => a.fileName || a.name || "").filter(Boolean),
    };
  }

  const e = await PostalMime.parse(data);
  const addrs = (list?: { address?: string; name?: string }[]) => (list ?? []).filter((a) => a.address);
  const to = addrs(e.to as never);
  const cc = addrs(e.cc as never);
  const from = e.from as { address?: string; name?: string } | undefined;
  return {
    subject: e.subject?.trim() || null,
    from: from ? person(from.name, from.address) : null,
    to: to.map((a) => person(a.name, a.address)).join(", ") || null,
    cc: cc.map((a) => person(a.name, a.address)).join(", ") || null,
    sentAt: e.date && !Number.isNaN(new Date(e.date).getTime()) ? new Date(e.date) : null,
    body: e.text ? cleanBody(e.text) : e.html ? htmlToText(e.html) : "",
    addresses: [from?.address ?? "", ...to.map((a) => a.address!), ...cc.map((a) => a.address!)].filter((a) => a.includes("@")),
    attachmentNames: (e.attachments ?? []).map((a) => a.filename ?? "").filter(Boolean),
  };
}
