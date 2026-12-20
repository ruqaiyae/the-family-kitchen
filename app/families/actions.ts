"use server";

// Start a family or join one. The database checks who is asking (see the setup file's actions).
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type FamilyState = { error?: string; value?: string } | undefined;

export async function createFamily(_prev: FamilyState, formData: FormData): Promise<FamilyState> {
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return { error: "Give your family a name, for example The Khan Family." };
  if (name.length > 80) return { error: "Use a shorter name (80 characters at most).", value: name };

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) redirect("/login?next=/families");
  const { error } = await supabase.rpc("create_family", { family_name: name });
  if (error) return { error: error.message.includes("Guests") ? error.message : "Starting the family didn't work just now. Please try again.", value: name };
  redirect("/families?started=1");
}

export async function joinFamily(_prev: FamilyState, formData: FormData): Promise<FamilyState> {
  // Accept either the bare code or a pasted link that ends with it.
  const raw = String(formData.get("code") ?? "").trim();
  const code = raw.split(/[/=?#]/).filter(Boolean).pop() ?? "";
  if (!code) return { error: "Paste the invite code a family member sent you." };

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) redirect("/login?next=/families");
  const { error } = await supabase.rpc("join_family", { invite_code: code });
  if (error) {
    const known = ["expired", "Make an account"].some((k) => error.message.includes(k));
    return { error: known ? error.message : "Joining didn't work just now. Please try again.", value: raw };
  }
  redirect("/families?joined=1");
}
