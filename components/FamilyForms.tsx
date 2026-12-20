"use client";

import { useActionState, useState } from "react";
import { createFamily, createInvite, joinFamily } from "@/app/families/actions";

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

export function JoinFamilyForm({ code }: { code?: string } = {}) {
  const [state, action, pending] = useActionState(joinFamily, undefined);
  if (code) {
    // Opened from an invite link: the code is already known.
    return (
      <form action={action} className="auth-form" noValidate>
        <input type="hidden" name="code" value={code} />
        <p className="form-error" role="alert">{state?.error ?? ""}</p>
        <button className="btn primary block" type="submit" disabled={pending}>
          {pending ? "Joining…" : "Join the family"}
        </button>
      </form>
    );
  }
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
        <span id="code-hint" className="hint">Paste the invite link or code the family&apos;s owner sent you. They last 7 days.</span>
      </label>
      <p className="form-error" role="alert">{state?.error ?? ""}</p>
      <button className="btn block" type="submit" disabled={pending}>
        {pending ? "Joining…" : "Join the family"}
      </button>
    </form>
  );
}

/** Owner only: make a 7-day invite link and copy it to send to a family member. */
export function InviteLink({ familyId, familyName }: { familyId: string; familyName: string }) {
  const [state, action, pending] = useActionState(createInvite, undefined);
  const [copied, setCopied] = useState(false);

  async function copy(link: string) {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      // Copying isn't allowed here: the link is selected so it can be copied by hand.
      (document.getElementById(`invite-${familyId}`) as HTMLInputElement | null)?.select();
    }
  }

  if (state?.link) {
    return (
      <div className="invite-box">
        <label className="field">
          {"Invite link for " + familyName}
          <input id={`invite-${familyId}`} readOnly value={state.link} onFocus={(e) => e.currentTarget.select()} />
          <span className="hint">Send it to one family member. It works for 7 days.</span>
        </label>
        <button type="button" className="btn small" onClick={() => void copy(state.link!)}>
          {copied ? "Copied" : "Copy link"}
        </button>
        <span className="sr-only" role="status">{copied ? "Link copied" : ""}</span>
      </div>
    );
  }
  return (
    <form action={action} className="invite-box">
      <input type="hidden" name="family" value={familyId} />
      <button className="btn small" type="submit" disabled={pending}>
        {pending ? "Making a link…" : "Invite someone"}
      </button>
      <p className="form-error" role="alert">{state?.error ?? ""}</p>
    </form>
  );
}
