// Where an invite link lands. Signed in: one button to join. Signed out: sign in or make an
// account first, then come straight back here.
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { JoinFamilyForm } from "@/components/FamilyForms";
import { getCurrentUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Join a family · The Family Kitchen" };

export default function Page({ params }: PageProps<"/join/[code]">) {
  return (
    <main className="auth-page">
      <div className="auth-card">
        <h1>You&apos;re invited</h1>
        <p className="lede">A family member invited you to share their family&apos;s recipe book on The Family Kitchen.</p>
        <Suspense fallback={<p className="muted-note">Loading…</p>}>
          <Join params={params} />
        </Suspense>
      </div>
    </main>
  );
}

async function Join({ params }: { params: PageProps<"/join/[code]">["params"] }) {
  const { code } = await params;
  const back = encodeURIComponent(`/join/${code}`);
  const user = await getCurrentUser();

  if (!user) {
    return (
      <div className="auth-form">
        <Link className="btn primary block" href={`/signup?next=${back}`}>Make an account to join</Link>
        <Link className="btn block" href={`/login?next=${back}`}>I already have an account</Link>
      </div>
    );
  }
  if (user.isGuest) {
    return (
      <p className="form-note">
        You&apos;re exploring as a guest. Sign out from the menu at the top right, then open this link again to make an
        account and join.
      </p>
    );
  }
  return <JoinFamilyForm code={code} />;
}
