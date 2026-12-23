"use client";

// Sticky header that shrinks on scroll, plus the round "back to top" button.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { AccountMenu } from "@/components/AccountMenu";

const ICON = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;

// The icons only show on phones, where the links become a tab bar at the bottom of the screen.
const PAGES = [
  {
    href: "/",
    label: "Recipes",
    icon: <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" {...ICON}><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z" /><path d="M4 19V5" /></svg>,
  },
  {
    href: "/calendar",
    label: "Meal planner",
    icon: <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" {...ICON}><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>,
  },
  {
    href: "/groceries",
    label: "Groceries",
    icon: <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" {...ICON}><path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" /></svg>,
  },
  {
    href: "/cooking",
    label: "Cooking",
    icon: <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" {...ICON}><circle cx="12" cy="9" r="6" /><path d="m8.5 14-1.5 7 5-3 5 3-1.5-7" /></svg>,
  },
];

// The page address is only known in the browser, so the links that mark the current page,
// and the account button, sit inside Suspense: the header is built ahead of time without them.
function PageLinks({ current }: { current?: string }) {
  return PAGES.map((p) => (
    <Link key={p.href} href={p.href} aria-current={current === p.href ? "page" : undefined}>
      {p.icon}
      {p.label}
    </Link>
  ));
}

function CurrentPageLinks() {
  return <PageLinks current={usePathname()} />;
}

export function SiteHeader() {
  const [shrunk, setShrunk] = useState(false);
  const shrunkRef = useRef(false);

  useEffect(() => {
    // Hysteresis: shrink well past the point where the header's own height change (~35px)
    // could pull the scroll position back across the threshold, and only expand again near
    // the very top. A single threshold made the header flicker at one scroll spot.
    function onScroll() {
      const y = window.scrollY || document.documentElement.scrollTop || 0;
      if (!shrunkRef.current && y > 160) shrunkRef.current = true;
      else if (shrunkRef.current && y < 40) shrunkRef.current = false;
      setShrunk(shrunkRef.current);
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header className={"site-head" + (shrunk ? " shrunk" : "")} id="siteHead">
      <div className="head-inner">
        <Link href="/" className="brand" style={{ color: "inherit", textDecoration: "none" }}>
          The Family <em>Kitchen</em>
        </Link>
        <nav className="pages" aria-label="Pages">
          <Suspense fallback={<PageLinks />}>
            <CurrentPageLinks />
          </Suspense>
        </nav>
        <Suspense fallback={<div className="account" />}>
          <AccountMenu />
        </Suspense>
      </div>
    </header>
  );
}

export function ToTopButton() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const onScroll = () => setShow((window.scrollY || document.documentElement.scrollTop || 0) > 500);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return (
    <button
      className={"to-top" + (show ? " show" : "")}
      id="toTop"
      aria-label="Back to top"
      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
    >
      ↑
    </button>
  );
}
