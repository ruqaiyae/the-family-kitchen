import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { FamilyForms } from "./forms-section";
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

async function Families({ searchParams }: { searchParams: PageProps<"/families">["searchParams"] }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/families");
  const params = await searchParams;

  const supabase = await createClient();
  const { data: rows, error } = await supabase
    .from("family_members")
    .select("role, families(id, name)")
    .eq("user_id", user.id)
    .order("joined_at");
  type Row = { role: string; families: { id: string; name: string } | null };
  const families = ((rows ?? []) as unknown as Row[]).flatMap((r) => (r.families ? [{ ...r.families, role: r.role }] : []));

  return (
    <>
      <header className="families-head">
        <p className="eyebrow">Signed in as {user.name}</p>
        <h1>{families.length ? "Your families" : `Welcome, ${user.name}`}</h1>
        <p className="lede">
          {families.length
            ? "Recipes are shared with everyone in a family. Your meal planner and grocery list stay yours."
            : "Start a recipe book for your family, or join one a family member already started."}
        </p>
      </header>

      {params.started === "1" && <p className="form-note" role="status">Your family is ready. Its recipe book starts empty.</p>}
      {params.joined === "1" && <p className="form-note" role="status">You&apos;re in. The family&apos;s recipes are shared with you now.</p>}
      {error && <p className="form-error" role="alert">Your families didn&apos;t load just now. Refresh the page to try again.</p>}

      {families.length > 0 && (
        <ul className="family-list">
          {families.map((f) => (
            <li key={f.id}>
              <span className="family-name">{f.name}</span>
              <span className="family-role">{f.role === "owner" ? "Owner" : "Member"}</span>
            </li>
          ))}
        </ul>
      )}

      <FamilyForms isGuest={user.isGuest} />
    </>
  );
}
