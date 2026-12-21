"use server";

// Start a family or join one. The database checks who is asking (see the setup file's actions).
import { headers } from "next/headers";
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

export type InviteState = { error?: string; link?: string } | undefined;

// Make an invite link for one of my families (owner only; the database checks).
export async function createInvite(_prev: InviteState, formData: FormData): Promise<InviteState> {
  const familyId = String(formData.get("family") ?? "");
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) redirect("/login?next=/families");
  const { data: code, error } = await supabase.rpc("create_invite", { fid: familyId });
  if (error || typeof code !== "string") {
    return { error: error?.message.includes("owner") ? error.message : "Making the link didn't work just now. Please try again." };
  }
  const origin = (await headers()).get("origin") ?? "";
  return { link: `${origin}/join/${code}` };
}

// ---- Planner sync -------------------------------------------------------------------------
// Two people who share a family can share one planner and grocery list. One asks, the other
// accepts and chooses whose meals to keep. Each action goes back to the families page with a note.

async function signedIn() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const me = data?.claims?.sub;
  if (!me) redirect("/login?next=/families");
  return { supabase, me };
}

function back(note: string): never {
  redirect(`/families?sync=${note}#planner`);
}

export async function askToSync(formData: FormData) {
  const to = String(formData.get("to") ?? "");
  const { supabase, me } = await signedIn();
  const { error } = await supabase.from("sync_requests").insert({ from_user: me, to_user: to });
  if (error) back(error.code === "23505" ? "open" : "failed");
  back("asked");
}

export async function cancelSync(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const { supabase, me } = await signedIn();
  const { error } = await supabase.from("sync_requests").update({ status: "cancelled", responded_at: new Date().toISOString() }).match({ id, from_user: me });
  back(error ? "failed" : "cancelled");
}

export async function declineSync(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const { supabase, me } = await signedIn();
  const { error } = await supabase.from("sync_requests").update({ status: "declined", responded_at: new Date().toISOString() }).match({ id, to_user: me });
  back(error ? "failed" : "declined");
}

export async function acceptSync(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const how = String(formData.get("how") ?? "");
  if (!["mine", "theirs", "combine"].includes(how)) back("choose");
  const { supabase } = await signedIn();
  const { error } = await supabase.rpc("accept_sync", { request_id: id, how });
  back(error ? "failed" : "accepted");
}

export async function stopSync() {
  const { supabase } = await signedIn();
  const { error } = await supabase.rpc("leave_sync");
  back(error ? "failed" : "stopped");
}

// Leave a family. The database moves ownership on, or deletes the family if nobody is left.
export async function leaveFamily(formData: FormData) {
  const familyId = String(formData.get("family") ?? "");
  const { supabase } = await signedIn();
  const { error } = await supabase.rpc("leave_family", { fid: familyId });
  redirect(error ? "/families?left=failed" : "/families?left=1");
}
