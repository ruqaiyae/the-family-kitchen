"use server";

// Sign in, sign up and sign out. These run on the server only.
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { safeNext } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type AuthState = { error?: string; field?: "name" | "email" | "password"; sent?: string; values?: { name?: string; email?: string } } | undefined;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function text(formData: FormData, key: string) {
  const v = formData.get(key);
  return typeof v === "string" ? v.trim() : "";
}

// Where to go after signing in: the page they came from, or set up a family if they have none.
async function landingPage(next: string) {
  if (next !== "/") return next;
  const supabase = await createClient();
  const { count } = await supabase.from("family_members").select("id", { count: "exact", head: true });
  return count ? "/" : "/families";
}

export async function signIn(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = text(formData, "email");
  const password = String(formData.get("password") ?? "");
  const next = safeNext(formData.get("next"));
  const values = { email };

  if (!EMAIL.test(email)) return { error: "Enter your email address, for example name@example.com.", field: "email", values };
  if (!password) return { error: "Enter your password.", field: "password", values };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    if (error.code === "email_not_confirmed") {
      return { error: "Confirm your email first. Open the link in the email we sent you, then sign in.", values };
    }
    if (error.code === "invalid_credentials") {
      return { error: "That email and password don't match an account. Check them and try again.", values };
    }
    if (error.status === 429) return { error: "Too many tries. Wait a minute, then try again.", values };
    return { error: "Signing in didn't work just now. Please try again.", values };
  }
  redirect(await landingPage(next));
}

export async function signUp(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const name = text(formData, "name");
  const email = text(formData, "email");
  const password = String(formData.get("password") ?? "");
  const values = { name, email };

  if (!name) return { error: "Enter your name, so your family knows who added what.", field: "name", values };
  if (name.length > 60) return { error: "Use a shorter name (60 characters at most).", field: "name", values };
  if (!EMAIL.test(email)) return { error: "Enter your email address, for example name@example.com.", field: "email", values };
  if (password.length < 8) return { error: "Use a password of at least 8 characters.", field: "password", values };
  if (password.length > 72) return { error: "Use a password of 72 characters at most.", field: "password", values };

  const origin = (await headers()).get("origin") ?? "";
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name: name }, emailRedirectTo: `${origin}/auth/confirm?next=/families` },
  });
  if (error) {
    if (error.code === "user_already_exists") return { error: "There's already an account with this email. Sign in instead.", values };
    if (error.code === "weak_password") return { error: "Choose a stronger password: longer, and harder to guess.", field: "password", values };
    if (error.status === 429) return { error: "Too many sign-ups just now. Wait a few minutes, then try again.", values };
    return { error: "Making your account didn't work just now. Please try again.", values };
  }
  // With email confirmation on, Supabase hides whether the email is already registered:
  // an existing account comes back with no identities.
  if (data.user && data.user.identities?.length === 0) {
    return { error: "There's already an account with this email. Sign in instead.", values };
  }
  if (data.session) redirect("/families");
  return { sent: email };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
