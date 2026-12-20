// Links in emails (confirm, password reset) and the return from Google land here. It signs the
// person in, then sends them on. A bad or old link goes to the sign-in page with a note.
import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { landingPage, safeNext } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const next = safeNext(url.searchParams.get("next"), "/families");
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const supabase = await createClient();

  let ok = false;
  if (code) {
    ok = !(await supabase.auth.exchangeCodeForSession(code)).error;
  } else if (tokenHash && type) {
    ok = !(await supabase.auth.verifyOtp({ type, token_hash: tokenHash })).error;
  }

  const dest = url.clone();
  dest.search = "";
  if (ok) {
    const landing = new URL(await landingPage(next), url.origin);
    dest.pathname = landing.pathname;
    dest.search = landing.search;
  } else if (url.searchParams.has("error")) {
    // Google sign-in was cancelled or refused.
    dest.pathname = "/login";
    dest.searchParams.set("google", "failed");
  } else {
    dest.pathname = "/login";
    dest.searchParams.set("link", "expired");
  }
  return NextResponse.redirect(dest);
}
