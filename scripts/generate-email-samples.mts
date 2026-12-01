/**
 * Writes test e-mails (FICTIONAL content) for the e-mail import:
 *   tests/fixtures/eksempel.eml  – a standard e-mail file
 *   tests/fixtures/eksempel.msg  – an Outlook message (OLE compound file, MAPI properties)
 *
 *   npx tsx scripts/generate-email-samples.mts
 */
import CFB from "cfb";
import { writeFileSync } from "node:fs";

const subject = "Tilbud på fyrretræ – uge 49";
const body = "Hej Peter\r\n\r\nTak for et godt møde i går. Som aftalt sender vi tilbud på 120 m³ KD-tørret fyr.\r\n\r\nVenlig hilsen\r\nDemo Salgschef";
const fromName = "Peter Jansen";
const fromEmail = "peter.jansen@houtbouw-noord.example";
const to = [{ name: "Demo Salgschef", email: "salgschef@firma.example", type: 1 }];
const cc = [{ name: "Indkøb", email: "inkoop@houtbouw-noord.example", type: 2 }];
const sent = new Date(Date.UTC(2026, 10, 24, 9, 30, 0));

// ---- .eml ------------------------------------------------------------------
const eml = [
  `From: ${fromName} <${fromEmail}>`,
  `To: ${to.map((t) => `${t.name} <${t.email}>`).join(", ")}`,
  `Cc: ${cc.map((t) => `${t.name} <${t.email}>`).join(", ")}`,
  `Subject: =?UTF-8?B?${Buffer.from(subject).toString("base64")}?=`,
  `Date: ${sent.toUTCString().replace("GMT", "+0000")}`,
  "MIME-Version: 1.0",
  'Content-Type: text/plain; charset="utf-8"',
  "Content-Transfer-Encoding: 8bit",
  "",
  body,
  "",
].join("\r\n");
writeFileSync("tests/fixtures/eksempel.eml", eml);

// ---- .msg ------------------------------------------------------------------
const utf16 = (s: string) => Buffer.from(s + "\0", "utf16le");
const tag = (id: number, type: number) => ((id << 16) | type) >>> 0;
const hex = (n: number) => n.toString(16).toUpperCase().padStart(8, "0");
const substg = (id: number, type = 0x001f) => `__substg1.0_${hex(tag(id, type))}`;

function propertyStream(headerSize: number, header: Buffer, fixed: { id: number; type: number; value: Buffer }[]) {
  const head = Buffer.alloc(headerSize);
  header.copy(head);
  const entries = fixed.map((p) => {
    const e = Buffer.alloc(16);
    e.writeUInt32LE(tag(p.id, p.type), 0);
    e.writeUInt32LE(6, 4); // readable | writable
    p.value.copy(e, 8);
    return e;
  });
  return Buffer.concat([head, ...entries]);
}

function filetime(d: Date) {
  const ticks = BigInt(d.getTime()) * BigInt(10000) + BigInt("116444736000000000");
  const b = Buffer.alloc(8);
  b.writeBigUInt64LE(ticks);
  return b;
}

const cfb = CFB.utils.cfb_new();
const add = (path: string, content: Buffer) => CFB.utils.cfb_add(cfb, path, content);

const recipients = [...to, ...cc];
const topHeader = Buffer.alloc(32);
topHeader.writeUInt32LE(recipients.length, 8); // next recipient id
topHeader.writeUInt32LE(0, 12); // next attachment id
topHeader.writeUInt32LE(recipients.length, 16); // recipient count
topHeader.writeUInt32LE(0, 20); // attachment count
add("/__properties_version1.0", propertyStream(32, topHeader, [
  { id: 0x0039, type: 0x0040, value: filetime(sent) }, // PR_CLIENT_SUBMIT_TIME
  { id: 0x0e06, type: 0x0040, value: filetime(sent) }, // PR_MESSAGE_DELIVERY_TIME
]));
add(`/${substg(0x001a)}`, utf16("IPM.Note")); // message class
add(`/${substg(0x0037)}`, utf16(subject)); // subject
add(`/${substg(0x0c1a)}`, utf16(fromName)); // sender name
add(`/${substg(0x0c1f)}`, utf16(fromEmail)); // sender e-mail
add(`/${substg(0x5d01)}`, utf16(fromEmail)); // sender SMTP address
add(`/${substg(0x0c1e)}`, utf16("SMTP")); // sender address type
add(`/${substg(0x1000)}`, utf16(body)); // body
add(`/${substg(0x0e04)}`, utf16(to.map((t) => t.name).join("; "))); // display to
add(`/${substg(0x0e03)}`, utf16(cc.map((t) => t.name).join("; "))); // display cc

recipients.forEach((r, i) => {
  const dir = `/__recip_version1.0_#${hex(i)}`;
  const type = Buffer.alloc(8);
  type.writeUInt32LE(r.type, 0);
  add(`${dir}/__properties_version1.0`, propertyStream(8, Buffer.alloc(8), [{ id: 0x0c15, type: 0x0003, value: type }]));
  add(`${dir}/${substg(0x3001)}`, utf16(r.name));
  add(`${dir}/${substg(0x3003)}`, utf16(r.email));
  add(`${dir}/${substg(0x39fe)}`, utf16(r.email));
  add(`${dir}/${substg(0x3002)}`, utf16("SMTP"));
});
add("/__nameid_version1.0/__substg1.0_00020102", Buffer.alloc(0));
add("/__nameid_version1.0/__substg1.0_00030102", Buffer.alloc(0));
add("/__nameid_version1.0/__substg1.0_00040102", Buffer.alloc(0));
CFB.utils.cfb_del(cfb, "/\u0001Sh33tJ5");

writeFileSync("tests/fixtures/eksempel.msg", CFB.write(cfb, { type: "buffer" }) as Buffer);
console.log("Skrev tests/fixtures/eksempel.eml og tests/fixtures/eksempel.msg");
