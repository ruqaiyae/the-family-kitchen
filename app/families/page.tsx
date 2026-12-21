import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { acceptSync, askToSync, cancelSync, declineSync, leaveFamily, stopSync } from "./actions";
import { FamilyForms } from "./forms-section";
import { InviteLink } from "@/components/FamilyForms";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Your families · The Family Kitchen" };

export default function Page({ searchParams }: PageProps<"/families">) {
  return (
    <main className="auth-page wide">
      <Suspense fallback={<p className="muted-note">Loading your families…</p>}>
        <Families searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

const SYNC_NOTES: Record<string, { text: string; error?: boolean }> = {
  asked: { text: "Request sent. Your planners join once they accept." },
  cancelled: { text: "Request cancelled." },
  declined: { text: "Request declined. Your planner stays as it was." },
  accepted: { text: "You now share one planner and one grocery list." },
  stopped: { text: "You have your own planner again. It starts as a copy of the shared one." },
  open: { text: "There's already an open request between you two.", error: true },
  choose: { text: "Choose whose meals to keep, then accept.", error: true },
  failed: { text: "That didn't work just now. Refresh the page and try again.", error: true },
};

type MemberRow = {
  family_id: string;
  user_id: string | null;
  placeholder_name: string | null;
  role: "owner" | "member";
  profiles: { display_name: string } | null;
};

async function Families({ searchParams }: { searchParams: PageProps<"/families">["searchParams"] }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/families");
  const params = await searchParams;

  const supabase = await createClient();
  const [fams, members, planner, requests] = await Promise.all([
    supabase.from("family_members").select("role, joined_at, families(id, name, is_sample)").eq("user_id", user.id).order("joined_at"),
    supabase.from("family_members").select("family_id, user_id, placeholder_name, role, profiles(display_name)").order("joined_at"),
    supabase.from("planner_members").select("user_id, placeholder_name, profiles(display_name)"),
    supabase
      .from("sync_requests")
      .select("id, from_user, to_user, from:profiles!sync_requests_from_user_fkey(display_name), to:profiles!sync_requests_to_user_fkey(display_name)")
      .eq("status", "pending")
      .order("created_at"),
  ]);
  const error = fams.error ?? members.error ?? planner.error ?? requests.error;

  type FamRow = { role: string; families: { id: string; name: string; is_sample: boolean } | null };
  const families = ((fams.data ?? []) as unknown as FamRow[]).flatMap((r) => (r.families ? [{ ...r.families, role: r.role }] : []));
  const memberRows = (members.data ?? []) as unknown as MemberRow[];
  const nameOf = (m: { placeholder_name: string | null; profiles: { display_name: string } | null }) =>
    m.placeholder_name ?? (m.profiles?.display_name || "A family member");

  type PlannerRow = { user_id: string | null; placeholder_name: string | null; profiles: { display_name: string } | null };
  const plannerRows = (planner.data ?? []) as unknown as PlannerRow[];
  const partners = plannerRows.filter((p) => p.user_id !== user.id);
  const onMyPlanner = new Set(plannerRows.map((p) => p.user_id).filter(Boolean));

  type RequestRow = { id: string; from_user: string; to_user: string; from: { display_name: string } | null; to: { display_name: string } | null };
  const reqs = (requests.data ?? []) as unknown as RequestRow[];
  const incoming = reqs.filter((r) => r.to_user === user.id);
  const outgoing = reqs.filter((r) => r.from_user === user.id);
  const pendingWith = new Set(reqs.flatMap((r) => [r.from_user, r.to_user]));

  // People I could ask: real members of my families, not me, not already on my planner.
  const candidates = new Map<string, string>();
  for (const m of memberRows) {
    if (m.user_id && m.user_id !== user.id && !onMyPlanner.has(m.user_id) && !pendingWith.has(m.user_id)) {
      candidates.set(m.user_id, nameOf(m));
    }
  }

  const sync = typeof params.sync === "string" ? SYNC_NOTES[params.sync] : undefined;

  return (
    <>
      <header className="families-head">
        <p className="eyebrow">Signed in as {user.name}</p>
        <h1>{families.length ? "Your families" : `Welcome, ${user.name}`}</h1>
        <p className="lede">
          {families.length
            ? "Recipes are shared with everyone in a family. Your meal planner and grocery list stay yours, unless you sync them with someone."
            : "Start a recipe book for your family, or join one a family member already started."}
        </p>
      </header>

      {params.started === "1" && <p className="form-note" role="status">Your family is ready. Its recipe book starts empty. Invite people with the button below.</p>}
      {params.left === "1" && <p className="form-note" role="status">You&apos;ve left the family.</p>}
      {params.left === "failed" && <p className="form-error" role="alert">Leaving didn&apos;t work just now. Refresh the page and try again.</p>}
      {params.joined === "1" && <p className="form-note" role="status">You&apos;re in. The family&apos;s recipes are shared with you now.</p>}
      {error && <p className="form-error" role="alert">Some of this page didn&apos;t load just now. Refresh the page to try again.</p>}

      {families.length > 0 && (
        <ul className="family-list">
          {families.map((f) => {
            const people = memberRows.filter((m) => m.family_id === f.id);
            return (
              <li key={f.id}>
                <div className="family-top">
                  <span className="family-name">{f.name}</span>
                  <span className="family-role">{f.role === "owner" ? "Owner" : "Member"}</span>
                </div>
                <p className="family-people">
                  {people.map((m) => (m.user_id === user.id ? "You" : nameOf(m)) + (m.role === "owner" ? " (owner)" : "")).join(", ")}
                </p>
                {f.role === "owner" && !user.isGuest && <InviteLink familyId={f.id} familyName={f.name} />}
                {!user.isGuest && !f.is_sample && (
                  <LeaveFamily
                    familyId={f.id}
                    familyName={f.name}
                    owner={f.role === "owner"}
                    others={people.filter((m) => m.user_id && m.user_id !== user.id).length}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}

      {!user.isGuest && families.length > 0 && (
        <section className="auth-card sync-card" id="planner" aria-labelledby="planner-h">
          <h2 id="planner-h">Share your planner</h2>
          <p className="muted-note">
            Sync with someone in your family and you&apos;ll both see and change one meal planner and one grocery list.
          </p>
          {sync && (
            <p className={sync.error ? "form-error" : "form-note"} role={sync.error ? "alert" : "status"}>
              {sync.text}
            </p>
          )}

          {partners.length > 0 && (
            <div className="sync-row">
              <p>
                <strong>{"Synced with " + partners.map(nameOf).join(" and ") + "."}</strong>
              </p>
              <form action={stopSync}>
                <button className="btn small" type="submit">Stop syncing</button>
              </form>
            </div>
          )}

          {incoming.map((r) => (
            <form key={r.id} action={acceptSync} className="sync-request">
              <input type="hidden" name="id" value={r.id} />
              <fieldset>
                <legend>{(r.from?.display_name || "A family member") + " wants to share a planner with you."}</legend>
                <p className="muted-note">Choose which meals and grocery ticks to keep for both of you:</p>
                <label className="choice">
                  <input type="radio" name="how" value="mine" required /> Keep my planner
                </label>
                <label className="choice">
                  <input type="radio" name="how" value="theirs" /> {"Use " + (r.from?.display_name || "their") + "'s planner"}
                </label>
                <label className="choice">
                  <input type="radio" name="how" value="combine" /> Combine them. Where you both planned the same meal, yours stays.
                </label>
              </fieldset>
              <div className="sync-actions">
                <button className="btn primary small" type="submit">Accept</button>
                <button className="btn small" type="submit" formAction={declineSync} formNoValidate>Decline</button>
              </div>
            </form>
          ))}

          {outgoing.map((r) => (
            <form key={r.id} action={cancelSync} className="sync-row">
              <input type="hidden" name="id" value={r.id} />
              <p>{"Waiting for " + (r.to?.display_name || "them") + " to accept."}</p>
              <button className="btn small" type="submit">Cancel request</button>
            </form>
          ))}

          {candidates.size > 0 ? (
            <ul className="sync-people">
              {Array.from(candidates).map(([id, name]) => (
                <li key={id}>
                  <span>{name}</span>
                  <form action={askToSync}>
                    <input type="hidden" name="to" value={id} />
                    <button className="btn small" type="submit">Ask to sync</button>
                  </form>
                </li>
              ))}
            </ul>
          ) : (
            !partners.length && !reqs.length && <p className="muted-note">Once someone joins one of your families, you can ask them here.</p>
          )}
        </section>
      )}

      <FamilyForms isGuest={user.isGuest} />
    </>
  );
}

/** Leave a family, after saying plainly what happens. Opens on click, so it's never one tap by accident. */
function LeaveFamily({ familyId, familyName, owner, others }: { familyId: string; familyName: string; owner: boolean; others: number }) {
  const last = others === 0;
  return (
    <details className="leave-family">
      <summary>Leave this family</summary>
      <div className="leave-body">
        <ul>
          {last ? (
            <li>
              <strong>You&apos;re the only one in {familyName}, so leaving deletes the family and all its recipes.</strong>{" "}
              This can&apos;t be undone.
            </li>
          ) : (
            <>
              <li>You&apos;ll stop seeing {familyName}&apos;s recipes. Recipes you added stay with the family.</li>
              {owner && <li>The person who has been in the family longest becomes its owner.</li>}
            </>
          )}
          <li>
            Meals from this family&apos;s recipes come off your meal planner, unless someone you share your planner with
            is still in the family.
          </li>
        </ul>
        <form action={leaveFamily}>
          <input type="hidden" name="family" value={familyId} />
          <button className="btn small danger" type="submit">
            {last ? `Delete ${familyName} and leave` : `Leave ${familyName}`}
          </button>
        </form>
      </div>
    </details>
  );
}
