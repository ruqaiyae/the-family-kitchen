import type { Metadata } from "next";
import { Suspense } from "react";
import { ForgotPasswordForm } from "@/components/AuthForms";

export const metadata: Metadata = { title: "Reset your password · The Family Kitchen" };

export default function Page() {
  return (
    <main className="auth-page">
      <div className="auth-card">
        <h1>Forgot your password?</h1>
        <p className="lede">Enter the email you signed up with and we&apos;ll send you a link to choose a new one.</p>
        <Suspense fallback={<p className="muted-note">Loading…</p>}>
          <ForgotPasswordForm />
        </Suspense>
      </div>
    </main>
  );
}
