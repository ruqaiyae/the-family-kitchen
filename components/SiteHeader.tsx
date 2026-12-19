"use client";

// Sticky header that shrinks on scroll, plus the round "back to top" button.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const PAGES = [
  { href: "/", label: "Home" },
  { href: "/calendar", label: "Meal Calendar" },
  { href: "/groceries", label: "Groceries" },
];

export function SiteHeader() {
  const pathname = usePathname();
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
        <div className="brand">
          The Family <em>Kitchen</em>
        </div>
        <nav className="pages" aria-label="Pages">
          {PAGES.map((p) => (
            <Link key={p.href} href={p.href} aria-current={pathname === p.href ? "page" : undefined}>
              {p.label}
            </Link>
          ))}
        </nav>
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
