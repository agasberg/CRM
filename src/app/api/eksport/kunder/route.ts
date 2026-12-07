import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { listOrganizationsForExport, listUsers } from "@/lib/data/organizations";
import { parseListParams, visitFilters } from "@/domain/organizations/list-params";
import { buildCustomerWorkbook } from "@/domain/organizations/excel-export";
import { customerClassLabel, organizationStatusLabel } from "@/i18n/da";
import { formatDateTime, toDanishIsoDate } from "@/lib/format";

const visitFilterLabel: Record<keyof typeof visitFilters, string> = {
  forfalden: "Forfalden",
  aldrig: "Aldrig besøgt",
  snart: "Snart",
  iorden: "I orden",
  ingen: "Ingen faste besøg",
};

/** The customer list as an Excel file, with the same search and filters as on screen. */
export async function GET(req: NextRequest) {
  await getCurrentUser();
  const params = parseListParams(Object.fromEntries(req.nextUrl.searchParams));
  const [rows, users] = await Promise.all([listOrganizationsForExport(params), listUsers()]);

  const filters = [
    params.q && `Søgning: "${params.q}"`,
    params.ansvarlig && `Kundeansvarlig: ${users.find((u) => u.id === params.ansvarlig)?.full_name ?? "?"}`,
    params.klasse && `Klasse ${customerClassLabel[params.klasse as "A" | "B" | "C"]}`,
    params.status && `Status: ${organizationStatusLabel[params.status as "prospect" | "active" | "inactive"]}`,
    params.marked && `Marked: ${params.marked}`,
    params.besoeg && `Besøg: ${visitFilterLabel[params.besoeg]}`,
  ].filter(Boolean).join(" · ");

  const file = await buildCustomerWorkbook(rows, filters, formatDateTime(new Date().toISOString()));
  return new NextResponse(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="kunder-${toDanishIsoDate()}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
