import type { Metadata } from "next";
import { Suspense } from "react";
import { SignUpForm } from "@/components/AuthForms";

export const metadata: Metadata = { title: "Make an account · The Family Kitchen" };

export default function Page() {
  return (
    <main className="auth-page">
      <div className="auth-card">
        <h1>Make an account</h1>
        <p className="lede">Then start your family&apos;s recipe book, or join one with an invite code.</p>
        <Suspense fallback={<p className="muted-note">Loading…</p>}>
          <SignUpForm />
        </Suspense>
      </div>
    </main>
  );
}
