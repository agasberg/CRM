import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/safe-redirect";

/**
 * Links in e-mails from the login system (reset password, confirm e-mail)
 * land here with a one-time code, which is exchanged for a login session.
 */
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const next = safeNextPath(request.nextUrl.searchParams.get("next"), "/i-dag");
  const url = request.nextUrl.clone();
  url.search = "";
  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      url.pathname = next;
      return NextResponse.redirect(url);
    }
  }
  url.pathname = "/login";
  url.searchParams.set("fejl", "link");
  return NextResponse.redirect(url);
}
