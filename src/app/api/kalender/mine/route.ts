import type { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getMyEvents } from "@/lib/data/calendar";
import { buildIcs } from "@/domain/calendar/ics";
import { addDaysIso, toDanishIsoDate } from "@/lib/format";
import { icsResponse } from "../ics-response";

/** My planned visits and open tasks for the next 90 days (overdue tasks from the last 30 days too). */
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  const today = toDanishIsoDate();
  const events = await getMyEvents(user.id, addDaysIso(today, -30), addDaysIso(today, 90), req.nextUrl.origin);
  return icsResponse(buildIcs(events, "CRM – mine besøg og opgaver"), `crm-kalender-${today}.ics`);
}
