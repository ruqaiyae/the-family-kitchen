// Free Supabase projects pause after a week with no activity. Vercel calls this once a day
// (see vercel.json) so the database always gets at least one visit.
//
// It asks the database for one family as a signed-out visitor. The access rules refuse that,
// which is fine: the question still reaches the database, and nothing is read or changed.
import { createClient } from "@supabase/supabase-js";

export async function GET(request: Request) {
  // Reading the request keeps this from being built ahead of time: it runs on every call.
  void request.headers;
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false },
  });
  const { error } = await supabase.from("families").select("id").limit(1);
  // A refusal from the access rules (42501) still means the database answered.
  const reached = !error || error.code === "42501";
  return Response.json({ ok: reached }, { status: reached ? 200 : 502, headers: { "Cache-Control": "no-store" } });
}
