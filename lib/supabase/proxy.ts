// Keeps people signed in: on each page request, refreshes the session if it has expired and
// passes the fresh session cookies to both the page and the browser. Used by proxy.ts.
// Nothing is blocked here yet; pages decide for themselves what a signed-out visitor sees.
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  // A new client for every request; never shared between requests.
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => supabaseResponse.cookies.set(name, value, options));
          Object.entries(headers).forEach(([key, value]) => supabaseResponse.headers.set(key, value));
        },
      },
    },
  );

  // Supabase's guidance: run nothing between creating the client and this call, or people can
  // be signed out at random. getClaims() checks the session and refreshes it when needed.
  await supabase.auth.getClaims();

  // Return this exact response: it carries the refreshed cookies.
  return supabaseResponse;
}
