import { CreateFamilyForm, JoinFamilyForm } from "@/components/FamilyForms";

export function FamilyForms({ isGuest }: { isGuest: boolean }) {
  if (isGuest) {
    return <p className="form-note">You&apos;re exploring as a guest. Make an account to start or join a real family.</p>;
  }
  return (
    <div className="family-forms">
      <section className="auth-card" aria-labelledby="start-h">
        <h2 id="start-h">Start a family</h2>
        <p className="muted-note">You&apos;ll be its owner and can invite others.</p>
        <CreateFamilyForm />
      </section>
      <section className="auth-card" aria-labelledby="join-h">
        <h2 id="join-h">Join a family</h2>
        <p className="muted-note">Use the invite code a family member sent you.</p>
        <JoinFamilyForm />
      </section>
    </div>
  );
}
