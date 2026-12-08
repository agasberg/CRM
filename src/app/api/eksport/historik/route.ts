import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { listUsers } from "@/lib/data/organizations";
import { historyCustomers, loadHistory, logHistoryExport } from "@/lib/data/history-export";
import { parseListParams } from "@/domain/organizations/list-params";
import { describeListFilters } from "@/domain/organizations/list-filter-text";
import { buildHistoryWorkbook, parseHistoryOptions } from "@/domain/organizations/history-export";
import { formatDateTime, toDanishIsoDate } from "@/lib/format";

/**
 * Admin: history of one customer (?kunde=<id>) or of every customer matching the
 * list filters, as an Excel file. Period and contents come from the URL
 * (periode, fra, til, med). The export is written to the change log.
 */
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user.isAdmin) return new NextResponse("Kun administratorer kan hente historik.", { status: 403 });

  const sp = req.nextUrl.searchParams;
  const opt = parseHistoryOptions(sp, toDanishIsoDate());
  if ("error" in opt) return new NextResponse(opt.error, { status: 400 });

  const one = sp.get("kunde");
  if (one !== null && !/^[0-9a-f-]{36}$/i.test(one)) return new NextResponse("Ugyldigt id", { status: 400 });
  const list = parseListParams(Object.fromEntries(sp));
  const [customers, users] = await Promise.all([historyCustomers(one ? { id: one } : { list }), listUsers()]);
  if (customers.length === 0) return new NextResponse("Ingen kunder matcher.", { status: 404 });

  const filterText = one ? "" : describeListFilters(list, users);
  const data = await loadHistory(customers, opt);
  const userName = (id: string | null) => (id ? users.find((u) => u.id === id)?.full_name ?? "Ukendt bruger" : "System");
  const file = await buildHistoryWorkbook(data, {
    exportedAt: formatDateTime(new Date().toISOString()), exportedBy: user.fullName, periodText: opt.periodText, filterText, userName,
  });
  await logHistoryExport(customers, opt, filterText);

  const slug = one ? customers[0].name.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 50) : "kunder";
  return new NextResponse(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="historik-${encodeURIComponent(slug)}-${toDanishIsoDate()}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
