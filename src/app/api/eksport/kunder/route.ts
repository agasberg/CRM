import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { listOrganizationsForExport, listUsers } from "@/lib/data/organizations";
import { parseListParams } from "@/domain/organizations/list-params";
import { describeListFilters } from "@/domain/organizations/list-filter-text";
import { buildCustomerWorkbook } from "@/domain/organizations/excel-export";
import { formatDateTime, toDanishIsoDate } from "@/lib/format";

/** The customer list as an Excel file, with the same search and filters as on screen. */
export async function GET(req: NextRequest) {
  await getCurrentUser();
  const params = parseListParams(Object.fromEntries(req.nextUrl.searchParams));
  const [rows, users] = await Promise.all([listOrganizationsForExport(params), listUsers()]);

  const filters = describeListFilters(params, users);

  const file = await buildCustomerWorkbook(rows, filters, formatDateTime(new Date().toISOString()));
  return new NextResponse(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="kunder-${toDanishIsoDate()}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
