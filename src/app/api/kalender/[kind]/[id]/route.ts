import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getTaskEvent, getVisitEvent } from "@/lib/data/calendar";
import { buildIcs } from "@/domain/calendar/ics";
import { icsResponse } from "../../ics-response";
import { getRequestMessages } from "@/i18n/server";

/** One planned visit (/api/kalender/besoeg/<id>) or task (/api/kalender/opgave/<id>) as a calendar file. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const [, m] = await Promise.all([getCurrentUser(), getRequestMessages()]);
  const { kind, id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id) || (kind !== "besoeg" && kind !== "opgave")) return new NextResponse(m.today.ics.invalidAddress, { status: 400 });
  const event = kind === "besoeg" ? await getVisitEvent(m, id, req.nextUrl.origin) : await getTaskEvent(m, id, req.nextUrl.origin);
  if (!event) return new NextResponse(m.today.ics.notFound, { status: 404 });
  return icsResponse(buildIcs([event], event.title), `${kind}-${event.date}.ics`);
}
