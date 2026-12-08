import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getRequestMessages } from "@/i18n/server";
import { exportCustomer } from "@/lib/data/export";

/** GDPR export of one customer as a JSON file. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const [, m] = await Promise.all([getCurrentUser(), getRequestMessages()]);
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new NextResponse(m.common.errors.invalidId, { status: 400 });
  const data = await exportCustomer(id);
  if (!data) return new NextResponse(m.common.errors.customerMissing, { status: 404 });
  const name = String(data.customer.name).replace(/[^\p{L}\p{N}]+/gu, "-").slice(0, 60);
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="eksport-kunde-${encodeURIComponent(name)}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
