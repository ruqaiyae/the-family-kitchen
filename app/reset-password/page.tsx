// The link in the reset email signs the person in and lands here to choose a new password.
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { NewPasswordForm } from "@/components/AuthForms";
import { getCurrentUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Choose a new password · The Family Kitchen" };

export default function Page() {
  return (
    <main className="auth-page">
      <div className="auth-card">
        <h1>Choose a new password</h1>
        <Suspense fallback={<p className="muted-note">Loading…</p>}>
          <Reset />
        </Suspense>
      </div>
    </main>
  );
}

async function Reset() {
  const user = await getCurrentUser();
  if (!user || user.isGuest) {
    return (
      <div className="auth-form">
        <p>This page opens from the link in a password reset email, and that link has expired or was already used.</p>
        <Link className="btn primary block" href="/forgot-password">Send a new link</Link>
      </div>
    );
  }
  return (
    <>
      <p className="lede">{user.email ? `For ${user.email}.` : "For your account."} You&apos;ll stay signed in.</p>
      <NewPasswordForm />
    </>
  );
}
