// Who is asking, when Muse (or another connected app) calls /mcp. Supabase signs the app in and
// gives it a token for one person; this checks that token. What the token can reach is decided by
// the database (supabase/migrations/20261223000000_connected_apps.sql), not here.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const NO_SESSION = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };

/** Where the public description of this connection lives: apps read it to find out where to sign in. */
export function resourceMetadata(origin: string) {
  return {
    resource: `${origin}/mcp`,
    resource_name: "The Family Kitchen",
    authorization_servers: [`${URL_}/auth/v1`],
    scopes_supported: ["openid"],
    bearer_methods_supported: ["header"],
  };
}

/**
 * The database as this person, seen through the connected app. Null when the token isn't one of
 * ours, has run out, or the person has disconnected the app. Throws if sign-in can't be reached.
 */
export async function connectedClient(token: string): Promise<SupabaseClient | null> {
  const { data } = await createClient(URL_, KEY, { auth: NO_SESSION }).auth.getClaims(token).catch(() => ({ data: null }));
  const claims = data?.claims;
  // Only tokens made for a connected app. A person's own sign-in token doesn't belong here.
  if (!claims?.sub || typeof claims.client_id !== "string" || claims.is_anonymous) return null;

  // A token lasts an hour, so ask whether it's still wanted: disconnecting works straight away.
  const live = await fetch(`${URL_}/auth/v1/oauth/userinfo`, {
    headers: { apikey: KEY, Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });
  if (live.status >= 500 || live.status === 429) throw new Error("sign-in unavailable");
  if (!live.ok) return null;

  return createClient(URL_, KEY, { accessToken: async () => token });
}
