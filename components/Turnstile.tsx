"use client";

// Cloudflare Turnstile, the bot check. Supabase checks the token it gives before it will make a
// guest visit, an account, a sign-in or a password reset email. Most people never see a puzzle:
// the widget only appears when Cloudflare isn't sure.
//
// Loaded straight from Cloudflare (no package). Until NEXT_PUBLIC_TURNSTILE_SITE_KEY is set,
// it does nothing and forms work without it.

import { useCallback, useEffect, useRef, useState } from "react";

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";
const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

type TurnstileApi = {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
};
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let loading: Promise<TurnstileApi> | null = null;
function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = SCRIPT;
    s.async = true;
    s.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error("Turnstile missing")));
    s.onerror = () => {
      loading = null;
      reject(new Error("Turnstile didn't load"));
    };
    document.head.appendChild(s);
  });
  return loading;
}

/**
 * The bot check for one form or button.
 * - `widget`: put it in the form; it stays empty unless Cloudflare needs a click.
 * - `token`: send it to Supabase as captchaToken. Each token works once.
 * - `ready`: true when there's a token, or when the check isn't switched on.
 * - `reset()`: get a fresh token after a try.
 * - `failed`: the check couldn't load (blocked or offline).
 */
export function useTurnstile(action: string) {
  const box = useRef<HTMLDivElement | null>(null);
  const id = useRef<string | null>(null);
  const [token, setToken] = useState("");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!SITE_KEY) return;
    let live = true;
    loadTurnstile()
      .then((t) => {
        if (!live || !box.current || id.current) return;
        id.current = t.render(box.current, {
          sitekey: SITE_KEY,
          action,
          appearance: "interaction-only",
          callback: (v: string) => {
            setToken(v);
            setFailed(false);
          },
          "expired-callback": () => setToken(""),
          "error-callback": () => {
            setToken("");
            setFailed(true);
          },
        });
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
      if (id.current) window.turnstile?.remove(id.current);
      id.current = null;
    };
  }, [action]);

  const reset = useCallback(() => {
    setToken("");
    if (id.current) window.turnstile?.reset(id.current);
  }, []);

  const widget = SITE_KEY ? <div ref={box} className="turnstile" /> : null;
  return { widget, token, ready: !SITE_KEY || !!token, reset, failed, on: !!SITE_KEY };
}

/** Shown under a form when the check can't load. */
export function TurnstileNote({ failed }: { failed: boolean }) {
  if (!failed) return null;
  return (
    <p className="form-error" role="alert">
      The check that you&apos;re not a robot didn&apos;t load. Turn off anything blocking challenges.cloudflare.com, or
      refresh the page.
    </p>
  );
}
