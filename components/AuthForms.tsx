"use client";

// The sign-in and sign-up forms. They send to server actions; errors come back and show under the form.
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useActionState } from "react";
import { requestPasswordReset, setNewPassword, signIn, signUp, type AuthState } from "@/app/auth/actions";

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
  const [state, action, pending] = useActionState(signIn, undefined);
  const invalid = (f: string) => (state?.field === f ? true : undefined);

  return (
    <form action={action} className="auth-form" noValidate>
      {expired && !state && (
        <p className="form-note" role="status">
          That link has expired or was already used. Sign in below, or make an account again.
        </p>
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
      <ErrorNote state={state} />
      <button className="btn primary block" type="submit" disabled={pending}>
        {pending ? "Signing in…" : "Sign in"}
      </button>
      <p className="auth-switch">
        New here? <Link href={next === "/" ? "/signup" : `/signup?next=${encodeURIComponent(next)}`}>Make an account</Link>
      </p>
    </form>
  );
}

export function SignUpForm() {
  const params = useSearchParams();
  const next = params.get("next") ?? "";
  const [state, action, pending] = useActionState(signUp, undefined);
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
    <form action={action} className="auth-form" noValidate>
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
      <ErrorNote state={state} />
      <button className="btn primary block" type="submit" disabled={pending}>
        {pending ? "Making your account…" : "Make my account"}
      </button>
      <p className="auth-switch">
        Already have an account? <Link href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"}>Sign in</Link>
      </p>
    </form>
  );
}

export function ForgotPasswordForm() {
  const params = useSearchParams();
  const expired = params.get("link") === "expired";
  const [state, action, pending] = useActionState(requestPasswordReset, undefined);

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
    <form action={action} className="auth-form" noValidate>
      {expired && !state && (
        <p className="form-note" role="status">That reset link has expired or was already used. Ask for a new one below.</p>
      )}
      <label className="field">
        Email
        <input name="email" type="email" autoComplete="email" required defaultValue={state?.values?.email} aria-invalid={state?.field === "email" ? true : undefined} />
      </label>
      <ErrorNote state={state} />
      <button className="btn primary block" type="submit" disabled={pending}>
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
