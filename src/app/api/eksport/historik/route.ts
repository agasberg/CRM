import { NextResponse, type NextRequest } from "next/server";
import { listCompetitors } from "@/lib/data/competitors";
import { getCurrentUser } from "@/lib/auth";
import { listUsers } from "@/lib/data/organizations";
import { historyCustomers, loadHistory, logHistoryExport } from "@/lib/data/history-export";
import { parseListParams } from "@/domain/organizations/list-params";
import { describeListFilters } from "@/domain/organizations/list-filter-text";
import { buildHistoryWorkbook, parseHistoryOptions } from "@/domain/organizations/history-export";
import { formatDateTime, toDanishIsoDate } from "@/lib/format";
import { getRequestLocale } from "@/i18n/server";
import { messagesFor } from "@/i18n/messages";

/**
 * Admin: history of one customer (?kunde=<id>) or of every customer matching the
 * list filters, as an Excel file. Period and contents come from the URL
 * (periode, fra, til, med). The export is written to the change log.
 */
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  const locale = await getRequestLocale();
  const m = messagesFor(locale);
  const h = m.excel.history;
  if (!user.isAdmin) return new NextResponse(h.adminOnly, { status: 403 });

  const sp = req.nextUrl.searchParams;
  const opt = parseHistoryOptions(m, locale, sp, toDanishIsoDate());
  if ("error" in opt) return new NextResponse(opt.error, { status: 400 });

  const one = sp.get("kunde");
  if (one !== null && !/^[0-9a-f-]{36}$/i.test(one)) return new NextResponse(h.invalidId, { status: 400 });
  const list = parseListParams(Object.fromEntries(sp));
  const [customers, users, competitors] = await Promise.all([historyCustomers(one ? { id: one } : { list }), listUsers(), listCompetitors()]);
  if (customers.length === 0) return new NextResponse(h.noMatch, { status: 404 });

  const filterText = one ? "" : describeListFilters(m, list, users, competitors);
  const data = await loadHistory(m, locale, customers, opt);
  const userName = (id: string | null) => (id ? users.find((u) => u.id === id)?.full_name ?? m.common.unknownUser : m.common.system);
  const file = await buildHistoryWorkbook(m, data, {
    exportedAt: formatDateTime(new Date().toISOString(), locale), exportedBy: user.fullName, periodText: opt.periodText, filterText, userName,
    competitorName: (id: string) => competitors.find((c) => c.id === id)?.name ?? m.competitors.removed,
  });
  await logHistoryExport(customers, opt, filterText);

  const slug = one ? customers[0].name.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 50) : m.excel.fileCustomers;
  return new NextResponse(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${m.excel.fileHistory}-${encodeURIComponent(slug)}-${toDanishIsoDate()}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
