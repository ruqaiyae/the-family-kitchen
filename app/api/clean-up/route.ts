// Deletes dish photo files that no logged dish uses any more, such as those left when a guest's
// visit ends. Vercel calls this once a day (see vercel.json). The access rules stop giving
// out links to a photo as soon as its dish is gone. This removes the file itself.
//
// It needs the Supabase secret key, because it cleans up after everyone. It takes nothing from the
// request and only ever removes unused files, so an extra call does no harm.
import { createClient } from "@supabase/supabase-js";
import { BUCKET } from "@/lib/dishPhotoFiles";

export async function GET(request: Request) {
  // Reading the request keeps this from being built ahead of time: it runs on every call.
  void request.headers;
  const reply = (ok: boolean, status: number) => Response.json({ ok }, { status, headers: { "Cache-Control": "no-store" } });

  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) {
    console.error("clean-up: SUPABASE_SECRET_KEY isn't set, so leftover photos can't be deleted.");
    return reply(false, 503);
  }
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, { auth: { persistSession: false } });

  // The database lists up to 500 at a time. Five rounds is more than the storage limit can hold.
  let removed = 0;
  for (let round = 0; round < 5; round++) {
    const { data, error } = await supabase.rpc("unused_photos");
    if (error) {
      console.error("clean-up: couldn't list unused photos:", error.message);
      return reply(false, 502);
    }
    const names = (data ?? []) as string[];
    if (!names.length) break;
    const { data: gone, error: failed } = await supabase.storage.from(BUCKET).remove(names);
    if (failed || !gone?.length) {
      console.error("clean-up: couldn't delete photos:", failed?.message ?? "nothing was deleted");
      return reply(false, 502);
    }
    removed += gone.length;
    if (names.length < 500) break;
  }
  console.log(`clean-up: ${removed} unused photos deleted.`);
  return reply(true, 200);
}
