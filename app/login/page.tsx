import type { Metadata } from "next";
import { Suspense } from "react";
import { SignInForm } from "@/components/AuthForms";

export const metadata: Metadata = { title: "Sign in · The Family Kitchen" };

export default function Page() {
  return (
    <main className="auth-page">
      <div className="auth-card">
        <h1>Sign in</h1>
        <p className="lede">Your family&apos;s recipes, meal planner and grocery list are waiting.</p>
        <Suspense fallback={<p className="muted-note">Loading…</p>}>
          <SignInForm />
        </Suspense>
      </div>
    </main>
  );
}
