import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Logs the user out in this browser and shows the login page.
 * Used when the 30 days of a two-factor login have run out (?fejl=udloebet), and
 * when the user no longer has access (?fejl=adgang: deactivated or 2FA reset).
 */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  const url = request.nextUrl.clone();
  const reason = request.nextUrl.searchParams.get("fejl");
  url.pathname = "/login";
  url.search = "";
  if (reason === "udloebet" || reason === "adgang") url.searchParams.set("fejl", reason);
  return NextResponse.redirect(url);
}
