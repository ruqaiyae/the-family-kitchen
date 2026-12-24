// Connecting Muse, Meta's AI, so it can send Instagram recipes straight to the family's recipe book.
import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";
import { ConnectedApps, ConnectSteps, MuseFamily } from "@/components/Connect";
import { getCurrentUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Connect Muse · The Family Kitchen" };

export default function Page() {
  return (
    <main className="auth-page connect-page">
      <div className="auth-card">
        <h1>Connect Muse</h1>
        <p className="lede">
          Muse, Meta&apos;s AI, can read your saved Instagram posts. Connect it once, and it can send recipes here without
          any copying and pasting.
        </p>
        <Suspense fallback={<p className="muted-note">Loading…</p>}>
          <Connect />
        </Suspense>
      </div>
    </main>
  );
}

async function Connect() {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <div className="auth-form">
        <Link className="btn primary block" href="/login?next=/connect">Sign in to connect Muse</Link>
        <Link className="btn block" href="/signup?next=/connect">Make an account</Link>
      </div>
    );
  }
  if (user.isGuest) {
    return (
      <p className="form-note">
        You&apos;re exploring as a guest, and guest visits are deleted after 24 hours. To connect Muse, sign out from the
        menu at the top right, then make an account. As a guest, you can still{" "}
        <Link href="/add">paste a reply from Muse</Link>.
      </p>
    );
  }
  const host = (await headers()).get("host") ?? "";
  const address = `${/^(localhost|127\.0\.0\.1)(:|$)/.test(host) ? "http" : "https"}://${host}/mcp`;
  return (
    <>
      <ConnectSteps address={address} />
      <MuseFamily />
      <ConnectedApps />
    </>
  );
}
