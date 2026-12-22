"use client";

// The account button in the header: "Sign in" when signed out, or the person's initial with a
// small menu (Your families, Connect Muse, Sign out) when signed in. Updates as soon as someone signs in or out.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { signOut } from "@/app/auth/actions";
import { createClient } from "@/lib/supabase/client";

type Who = { name: string; email: string | null; isGuest: boolean } | null;

function whoFrom(user: { email?: string | null; is_anonymous?: boolean; user_metadata?: Record<string, unknown> } | null): Who {
  if (!user) return null;
  const meta = user.user_metadata ?? {};
  const name =
    (typeof meta.full_name === "string" && meta.full_name) ||
    (typeof meta.name === "string" && meta.name) ||
    (user.email ? user.email.split("@")[0] : "") ||
    (user.is_anonymous ? "Guest" : "You");
  return { name, email: user.email || null, isGuest: !!user.is_anonymous };
}

export function AccountMenu() {
  const pathname = usePathname();
  const [who, setWho] = useState<Who | undefined>(undefined); // undefined = still checking
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const supabase = createClient();
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setWho(whoFrom(session?.user ?? null)));
    return () => data.subscription.unsubscribe();
  }, []);

  // Signing in, up or out happens on the server, then moves to another page. Check again on
  // every page change so the header catches up.
  useEffect(() => {
    let live = true;
    createClient()
      .auth.getSession()
      .then(({ data }) => {
        if (live) setWho(whoFrom(data.session?.user ?? null));
      });
    return () => {
      live = false;
    };
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        btnRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (who === undefined) return <div className="account" aria-hidden="true" />;

  if (!who) {
    if (pathname === "/login" || pathname === "/signup") return <div className="account" />;
    return (
      <div className="account">
        <Link className="btn small" href="/login">Sign in</Link>
      </div>
    );
  }

  return (
    <div className="account" ref={boxRef}>
      <button
        ref={btnRef}
        className="avatar-btn"
        type="button"
        aria-expanded={open}
        aria-controls="accountMenu"
        aria-label={`Account: ${who.name}`}
        onClick={() => setOpen((o) => !o)}
      >
        <span aria-hidden="true">{who.name.trim().charAt(0).toUpperCase() || "?"}</span>
      </button>
      <div className="account-menu" id="accountMenu" hidden={!open}>
        <p className="who">
          <strong>{who.name}</strong>
          {who.email && <span>{who.email}</span>}
          {who.isGuest && <span>Exploring as a guest</span>}
        </p>
        <Link href="/families" onClick={() => setOpen(false)}>Your families</Link>
        {!who.isGuest && <Link href="/connect" onClick={() => setOpen(false)}>Connect Muse</Link>}
        <form action={signOut}>
          <button type="submit">Sign out</button>
        </form>
      </div>
    </div>
  );
}
