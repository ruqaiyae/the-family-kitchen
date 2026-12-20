"use client";

import { useActionState } from "react";
import { createFamily, joinFamily } from "@/app/families/actions";

export function CreateFamilyForm() {
  const [state, action, pending] = useActionState(createFamily, undefined);
  return (
    <form action={action} className="auth-form" noValidate>
      <label className="field">
        Family name
        <input name="name" required maxLength={80} placeholder="The Khan Family" defaultValue={state?.value} aria-invalid={state?.error ? true : undefined} />
      </label>
      <p className="form-error" role="alert">{state?.error ?? ""}</p>
      <button className="btn primary block" type="submit" disabled={pending}>
        {pending ? "Starting…" : "Start the family"}
      </button>
    </form>
  );
}

export function JoinFamilyForm() {
  const [state, action, pending] = useActionState(joinFamily, undefined);
  return (
    <form action={action} className="auth-form" noValidate>
      <label className="field">
        Invite code
        <input
          name="code"
          required
          autoComplete="off"
          spellCheck={false}
          defaultValue={state?.value}
          aria-describedby="code-hint"
          aria-invalid={state?.error ? true : undefined}
        />
        <span id="code-hint" className="hint">The family&apos;s owner can send you one. Codes last 7 days.</span>
      </label>
      <p className="form-error" role="alert">{state?.error ?? ""}</p>
      <button className="btn block" type="submit" disabled={pending}>
        {pending ? "Joining…" : "Join the family"}
      </button>
    </form>
  );
}
