"use client";

// The sign-in and sign-up forms. They send to server actions; errors come back and show under the form.
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { TurnstileNote, useTurnstile } from "./Turnstile";
import { requestPasswordReset, setNewPassword, signIn, signInWithGoogle, signUp, type AuthState } from "@/app/auth/actions";

function ErrorNote({ state }: { state: AuthState }) {
  return (
    <p className="form-error" role="alert" aria-live="assertive">
      {state?.error ?? ""}
    </p>
  );
}

export function SignInForm() {
  const params = useSearchParams();
  const next = params.get("next") ?? "/";
  const expired = params.get("link") === "expired";
  const googleFailed = params.get("google") === "failed";
  const [state, action, pending] = useActionState(signIn, undefined);
  const bot = useTurnstile("sign_in");
  const invalid = (f: string) => (state?.field === f ? true : undefined);

  return (
    <>
    <form action={action} className="auth-form" noValidate onSubmit={() => setTimeout(bot.reset, 0)}>
      {expired && !state && (
        <p className="form-note" role="status">
          That link has expired or was already used. Sign in below, or make an account again.
        </p>
      )}
      {googleFailed && !state && (
        <p className="form-error" role="alert">Signing in with Google didn&apos;t finish. Try again, or use your email and password.</p>
      )}
      <input type="hidden" name="next" value={next} />
      <label className="field">
        Email
        <input name="email" type="email" autoComplete="email" required defaultValue={state?.values?.email} aria-invalid={invalid("email")} />
      </label>
      <label className="field">
        Password
        <input name="password" type="password" autoComplete="current-password" required aria-invalid={invalid("password")} />
        <Link className="hint-link" href="/forgot-password">Forgot your password?</Link>
      </label>
      <input type="hidden" name="captchaToken" value={bot.token} />
      {bot.widget}
      <TurnstileNote failed={bot.failed} />
      <ErrorNote state={state} />
      <button className="btn primary block" type="submit" disabled={pending || !bot.ready}>
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
    <GoogleButton next={next} />
    <p className="auth-switch">
      New here? <Link href={next === "/" ? "/signup" : `/signup?next=${encodeURIComponent(next)}`}>Make an account</Link>
    </p>
    </>
  );
}

export function SignUpForm() {
  const params = useSearchParams();
  const next = params.get("next") ?? "";
  const [state, action, pending] = useActionState(signUp, undefined);
  const bot = useTurnstile("sign_up");
  const invalid = (f: string) => (state?.field === f ? true : undefined);

  if (state?.sent) {
    return (
      <div className="auth-form" role="status">
        <h2>Check your email</h2>
        <p>
          We sent a link to <strong>{state.sent}</strong>. Open it on this device to finish making your account.
        </p>
        <p className="muted-note">No email after a few minutes? Check your spam folder.</p>
      </div>
    );
  }

  return (
    <>
    <form action={action} className="auth-form" noValidate onSubmit={() => setTimeout(bot.reset, 0)}>
      {next && <input type="hidden" name="next" value={next} />}
      <label className="field">
        Your name
        <input name="name" autoComplete="name" required maxLength={60} defaultValue={state?.values?.name} aria-invalid={invalid("name")} />
      </label>
      <label className="field">
        Email
        <input name="email" type="email" autoComplete="email" required defaultValue={state?.values?.email} aria-invalid={invalid("email")} />
      </label>
      <label className="field">
        Password
        <input
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          aria-describedby="pw-hint"
          aria-invalid={invalid("password")}
        />
        <span id="pw-hint" className="hint">At least 8 characters.</span>
      </label>
      <input type="hidden" name="captchaToken" value={bot.token} />
      {bot.widget}
      <TurnstileNote failed={bot.failed} />
      <ErrorNote state={state} />
      <button className="btn primary block" type="submit" disabled={pending || !bot.ready}>
        {pending ? "Making your account…" : "Make my account"}
      </button>
    </form>
    <GoogleButton next={next || "/"} />
    <p className="auth-switch">
      Already have an account? <Link href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"}>Sign in</Link>
    </p>
    </>
  );
}

export function ForgotPasswordForm() {
  const params = useSearchParams();
  const expired = params.get("link") === "expired";
  const [state, action, pending] = useActionState(requestPasswordReset, undefined);
  const bot = useTurnstile("reset");

  if (state?.sent) {
    return (
      <div className="auth-form" role="status">
        <h2>Check your email</h2>
        <p>
          If there&apos;s an account for <strong>{state.sent}</strong>, we&apos;ve sent it a link to choose a new
          password. Open it on this device.
        </p>
        <p className="muted-note">No email after a few minutes? Check your spam folder.</p>
      </div>
    );
  }
  return (
    <form action={action} className="auth-form" noValidate onSubmit={() => setTimeout(bot.reset, 0)}>
      {expired && !state && (
        <p className="form-note" role="status">That reset link has expired or was already used. Ask for a new one below.</p>
      )}
      <label className="field">
        Email
        <input name="email" type="email" autoComplete="email" required defaultValue={state?.values?.email} aria-invalid={state?.field === "email" ? true : undefined} />
      </label>
      <input type="hidden" name="captchaToken" value={bot.token} />
      {bot.widget}
      <TurnstileNote failed={bot.failed} />
      <ErrorNote state={state} />
      <button className="btn primary block" type="submit" disabled={pending || !bot.ready}>
        {pending ? "Sending…" : "Email me a reset link"}
      </button>
      <p className="auth-switch">
        Remembered it? <Link href="/login">Sign in</Link>
      </p>
    </form>
  );
}

export function NewPasswordForm() {
  const [state, action, pending] = useActionState(setNewPassword, undefined);
  const invalid = (f: string) => (state?.field === f ? true : undefined);
  return (
    <form action={action} className="auth-form" noValidate>
      <label className="field">
        New password
        <input name="password" type="password" autoComplete="new-password" required minLength={8} aria-describedby="new-pw-hint" aria-invalid={invalid("password")} />
        <span id="new-pw-hint" className="hint">At least 8 characters.</span>
      </label>
      <label className="field">
        Type it again
        <input name="confirm" type="password" autoComplete="new-password" required aria-invalid={invalid("confirm")} />
      </label>
      <ErrorNote state={state} />
      <button className="btn primary block" type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save my new password"}
      </button>
    </form>
  );
}

/**
 * "Continue with Google". Shows only once Google sign-in is switched on in Supabase, which this
 * checks with Supabase's public settings, so the site never shows a button that can't work.
 */
export function GoogleButton({ next }: { next?: string }) {
  const [on, setOn] = useState(false);
  const [pending, setPending] = useState(false);
  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    fetch(`${url}/auth/v1/settings`, { headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY! } })
      .then((r) => (r.ok ? r.json() : null))
      .then((s) => setOn(s?.external?.google === true))
      .catch(() => setOn(false));
  }, []);
  if (!on) return null;
  return (
    <form action={signInWithGoogle} onSubmit={() => setPending(true)} className="google-form">
      <div className="or-line" aria-hidden="true"><span>or</span></div>
      {next && <input type="hidden" name="next" value={next} />}
      <button className="btn block google-btn" type="submit" disabled={pending}>
        <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
          <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
          <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
          <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
          <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
        </svg>
        {pending ? "Opening Google…" : "Continue with Google"}
      </button>
    </form>
  );
}
