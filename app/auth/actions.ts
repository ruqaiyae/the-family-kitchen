"use server";

// Sign in, sign up and sign out. These run on the server only.
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { landingPage, safeNext } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type AuthState = { error?: string; field?: "name" | "email" | "password" | "confirm"; sent?: string; values?: { name?: string; email?: string } } | undefined;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ROBOT = "The check that you're not a robot didn't go through. Please try again.";

// The bot check's token from the form (see components/Turnstile.tsx). Supabase verifies it.
function captcha(formData: FormData) {
  const v = formData.get("captchaToken");
  return typeof v === "string" && v ? v : undefined;
}

function text(formData: FormData, key: string) {
  const v = formData.get(key);
  return typeof v === "string" ? v.trim() : "";
}

export async function signIn(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = text(formData, "email");
  const password = String(formData.get("password") ?? "");
  const next = safeNext(formData.get("next"));
  const values = { email };

  if (!EMAIL.test(email)) return { error: "Enter your email address, for example name@example.com.", field: "email", values };
  if (!password) return { error: "Enter your password.", field: "password", values };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password, options: { captchaToken: captcha(formData) } });
  if (error) {
    if (error.code === "captcha_failed") return { error: ROBOT, values };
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
  const next = safeNext(formData.get("next"), "/families");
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
    options: {
      data: { full_name: name },
      emailRedirectTo: `${origin}/auth/confirm?next=${encodeURIComponent(next)}`,
      captchaToken: captcha(formData),
    },
  });
  if (error) {
    if (error.code === "captcha_failed") return { error: ROBOT, values };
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
  if (data.session) redirect(next);
  return { sent: email };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

// "Forgot your password?": email a link that signs the person in so they can choose a new one.
// The answer is the same whether or not the email has an account, so nobody can use this
// form to find out who has one.
export async function requestPasswordReset(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = text(formData, "email");
  if (!EMAIL.test(email)) return { error: "Enter your email address, for example name@example.com.", field: "email", values: { email } };
  const origin = (await headers()).get("origin") ?? "";
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin}/auth/confirm?next=/reset-password`,
    captchaToken: captcha(formData),
  });
  if (error?.code === "captcha_failed") return { error: ROBOT, values: { email } };
  if (error?.status === 429) {
    return { error: "Too many reset emails just now. Wait a few minutes, then try again.", values: { email } };
  }
  return { sent: email };
}

// Set a new password. Only works while signed in, which the link in the reset email does.
export async function setNewPassword(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  if (password.length < 8) return { error: "Use a password of at least 8 characters.", field: "password" };
  if (password.length > 72) return { error: "Use a password of 72 characters at most.", field: "password" };
  if (password !== confirm) return { error: "The two passwords don't match. Type the same password in both boxes.", field: "confirm" };

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims || claims.claims.is_anonymous) redirect("/forgot-password?link=expired");
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    if (error.code === "same_password") return { error: "That's your current password. Choose a different one.", field: "password" };
    if (error.code === "weak_password") return { error: "Choose a stronger password: longer, and harder to guess.", field: "password" };
    return { error: "Saving your new password didn't work just now. Please try again." };
  }
  redirect(await landingPage("/"));
}

// "Continue with Google": Supabase sends the person to Google, then back to /auth/confirm,
// which signs them in. A first visit makes the account, named as on their Google account.
export async function signInWithGoogle(formData: FormData) {
  const next = safeNext(formData.get("next"));
  const origin = (await headers()).get("origin") ?? "";
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${origin}/auth/confirm?next=${encodeURIComponent(next)}` },
  });
  if (error || !data.url) redirect("/login?google=failed");
  redirect(data.url);
}
