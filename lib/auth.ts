// Who is signed in, read on the server. Returns only what pages need, never the raw session.
import { createClient } from "@/lib/supabase/server";

export type CurrentUser = { id: string; name: string; email: string | null; isGuest: boolean };

export async function getCurrentUser(): Promise<CurrentUser | null> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;
  const { data: profile } = await supabase.from("profiles").select("display_name, is_guest").eq("id", claims.sub).maybeSingle();
  return {
    id: claims.sub,
    name: profile?.display_name || (typeof claims.email === "string" ? claims.email.split("@")[0] : "") || "You",
    email: typeof claims.email === "string" && claims.email ? claims.email : null,
    isGuest: profile?.is_guest ?? claims.is_anonymous === true,
  };
}

// Only allow going back to a page on this site ("/calendar"), never to another site ("//evil.test").
export function safeNext(value: unknown, fallback = "/"): string {
  return typeof value === "string" && value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\")
    ? value
    : fallback;
}

/** Where to go after signing in: the page they came from, or set up a family if they have none. */
export async function landingPage(next: string): Promise<string> {
  if (next !== "/") return next;
  const supabase = await createClient();
  const { count } = await supabase.from("family_members").select("id", { count: "exact", head: true });
  return count ? "/" : "/families";
}
