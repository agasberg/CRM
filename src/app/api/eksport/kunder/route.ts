import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { listCompetitors } from "@/lib/data/competitors";
import { listOrganizationsForExport, listUsers } from "@/lib/data/organizations";
import { parseListParams } from "@/domain/organizations/list-params";
import { describeListFilters } from "@/domain/organizations/list-filter-text";
import { buildCustomerWorkbook } from "@/domain/organizations/excel-export";
import { formatDateTime, toDanishIsoDate } from "@/lib/format";
import { getRequestLocale } from "@/i18n/server";
import { messagesFor } from "@/i18n/messages";

/** The customer list as an Excel file, with the same search and filters as on screen. */
export async function GET(req: NextRequest) {
  await getCurrentUser();
  const locale = await getRequestLocale();
  const m = messagesFor(locale);
  const params = parseListParams(Object.fromEntries(req.nextUrl.searchParams));
  const [rows, users, competitors] = await Promise.all([listOrganizationsForExport(params), listUsers(), listCompetitors()]);

  const filters = describeListFilters(m, params, users, competitors);

  const file = await buildCustomerWorkbook(m, rows, filters, formatDateTime(new Date().toISOString(), locale), competitors);
  return new NextResponse(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${m.excel.fileCustomers}-${toDanishIsoDate()}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
