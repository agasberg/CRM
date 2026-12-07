import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getTaskEvent, getVisitEvent } from "@/lib/data/calendar";
import { buildIcs } from "@/domain/calendar/ics";
import { icsResponse } from "../../ics-response";

/** One planned visit (/api/kalender/besoeg/<id>) or task (/api/kalender/opgave/<id>) as a calendar file. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ kind: string; id: string }> }) {
  await getCurrentUser();
  const { kind, id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id) || (kind !== "besoeg" && kind !== "opgave")) return new NextResponse("Ugyldig adresse", { status: 400 });
  const event = kind === "besoeg" ? await getVisitEvent(id, req.nextUrl.origin) : await getTaskEvent(id, req.nextUrl.origin);
  if (!event) return new NextResponse("Findes ikke eller er allerede udført", { status: 404 });
  return icsResponse(buildIcs([event], event.title), `${kind}-${event.date}.ics`);
}
