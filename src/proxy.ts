import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isLocale, localeCookie, negotiateLocale } from "@/i18n/locales";

/**
 * Runs before every page request:
 *  1. Refreshes the login session cookie.
 *  2. Sends visitors who are not logged in to /login.
 *  3. Picks the language (cookie, else the browser's language) and serves the
 *     page from /da/... or /en/... without changing the address in the browser.
 *     Visiting /en/kunder switches to English and goes on to /kunder.
 * The 2FA step is checked in src/lib/auth.ts (getCurrentUser), and the database
 * itself refuses data access until the 2FA code has been entered.
 * Security is ALSO enforced in the database (RLS), so this is a convenience layer.
 */
const PUBLIC_PATHS = ["/login", "/offline", "/opret-konto", "/auth"];
/** Route handlers that live outside the [lang] folder. */
const NO_LANGUAGE_PATHS = ["/api", "/auth"];
const oneYear = 60 * 60 * 24 * 365;

export async function proxy(request: NextRequest) {
  // /en/kunder or /da/kunder: switch language, then show the address without it.
  const first = request.nextUrl.pathname.split("/")[1];
  if (isLocale(first)) {
    const url = request.nextUrl.clone();
    url.pathname = request.nextUrl.pathname.slice(first.length + 1) || "/";
    const res = NextResponse.redirect(url);
    res.cookies.set(localeCookie, first, { path: "/", maxAge: oneYear, sameSite: "lax" });
    return res;
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
          for (const [key, value] of Object.entries(headers ?? {})) {
            response.headers.set(key, value);
          }
        },
      },
    },
  );

  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  const path = request.nextUrl.pathname;
  const isPublic = PUBLIC_PATHS.some((p) => path === p || path.startsWith(`${p}/`));

  if (!claims && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = path === "/" ? "" : `?next=${encodeURIComponent(path + request.nextUrl.search)}`;
    return NextResponse.redirect(url);
  }

  if (NO_LANGUAGE_PATHS.some((p) => path === p || path.startsWith(`${p}/`))) return response;

  // Serve the page in the user's language. The browser keeps showing /kunder.
  const saved = request.cookies.get(localeCookie)?.value;
  const locale = isLocale(saved) ? saved : negotiateLocale(request.headers.get("accept-language"));
  const url = request.nextUrl.clone();
  url.pathname = `/${locale}${path === "/" ? "" : path}`;
  const rewrite = NextResponse.rewrite(url, { request });
  // Keep what the login refresh above put on the response (cookies and headers).
  for (const c of response.cookies.getAll()) rewrite.cookies.set(c);
  response.headers.forEach((value, key) => {
    if (key.toLowerCase().startsWith("x-middleware-") || key.toLowerCase() === "set-cookie") return;
    rewrite.headers.set(key, value);
  });
  if (!isLocale(saved)) rewrite.cookies.set(localeCookie, locale, { path: "/", maxAge: oneYear, sameSite: "lax" });
  return rewrite;
}

export const config = {
  // Everything except static files, images, icons and the PWA files.
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|brand/|icons/|.*\\.(?:png|svg|jpg|jpeg|webp|ico|woff2)$).*)",
  ],
};
