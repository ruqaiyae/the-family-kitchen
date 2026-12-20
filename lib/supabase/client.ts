// Supabase client for code that runs in the browser (Client Components).
// It uses the publishable key, which is safe to ship to the browser: the database's
// row-level security rules decide what each signed-in person can read and change.
import { createBrowserClient } from "@supabase/ssr";

export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  );
}
