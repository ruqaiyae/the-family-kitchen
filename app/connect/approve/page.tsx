// Where Supabase sends someone when an app (Muse) asks to connect to their account. They see who is
// asking and what it can do, then allow or refuse. Signed out: sign in first, then come back here.
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ApproveApp } from "@/components/Connect";
import { getCurrentUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Allow this connection? · The Family Kitchen", robots: { index: false } };

export default function Page({ searchParams }: PageProps<"/connect/approve">) {
  return (
    <main className="auth-page">
      <div className="auth-card">
        <Suspense fallback={<p className="muted-note">Loading…</p>}>
          <Approve searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

async function Approve({ searchParams }: { searchParams: PageProps<"/connect/approve">["searchParams"] }) {
  const { authorization_id: id } = await searchParams;
  if (typeof id !== "string" || !/^[\w-]{1,200}$/.test(id)) {
    return (
      <>
        <h1>Nothing to approve</h1>
        <p className="lede">Start from Muse, and it will bring you here.</p>
        <Link className="btn block" href="/connect">How to connect Muse</Link>
      </>
    );
  }

  const user = await getCurrentUser();
  const back = encodeURIComponent(`/connect/approve?authorization_id=${id}`);
  if (!user) {
    return (
      <>
        <h1>Sign in first</h1>
        <p className="lede">An app wants to connect to your Family Kitchen account. Sign in to see what it&apos;s asking for.</p>
        <div className="auth-form">
          <Link className="btn primary block" href={`/login?next=${back}`}>Sign in</Link>
          <Link className="btn block" href="/connect">What is this?</Link>
        </div>
      </>
    );
  }
  if (user.isGuest) {
    return (
      <>
        <h1>You need an account</h1>
        <p className="lede">
          You&apos;re exploring as a guest, and guest visits are deleted after 24 hours. Sign out from the menu at the top
          right, make an account, then start again from Muse.
        </p>
      </>
    );
  }
  return <ApproveApp id={id} who={user.email ?? user.name} />;
}
