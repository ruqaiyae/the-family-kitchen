// Supabase client for code that runs on the server (Server Components, Server Functions, Route Handlers).
// It reads the signed-in person's session from cookies. Create a new one for each request.
import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";

export async function createClient() {
  const cookieStore = await cookies();
  // Supabase checks the session against the current time. io() tells Next.js this happens at
  // request time, so it never tries to bake a signed-in page into the prebuilt version.
  await io();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
          } catch {
            // Server Components can't write cookies. That's fine: proxy.ts refreshes sessions.
          }
        },
      },
    },
  );
}
