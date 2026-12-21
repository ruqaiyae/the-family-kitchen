"use client";

// Decides what a page shows before its own content: a loading note, a "try again" note, or, for
// signed-out visitors, what the app offers and how to get in. No recipes reach signed-out visitors.
import Image from "next/image";
import Link from "next/link";
import heroImg from "@/images/recipes/chicken-biryani.jpg";
import { useApp } from "./AppState";
import { TurnstileNote, useTurnstile } from "./Turnstile";

export function Gate({ page, children }: { page: "home" | "planner" | "groceries"; children: React.ReactNode }) {
  const { status, reload } = useApp();

  if (status === "loading") {
    return (
      <section className="page gate-note" aria-busy="true">
        <p role="status">Loading your kitchen…</p>
      </section>
    );
  }
  if (status === "error") {
    return (
      <section className="page gate-note">
        <h1 className="page-title">Your kitchen didn&apos;t load</h1>
        <p>Check your connection, then try again.</p>
        <button className="btn primary" onClick={() => void reload()}>Try again</button>
      </section>
    );
  }
  if (status === "signedOut") return page === "home" ? <Welcome /> : <SignInPrompt page={page} />;
  return <>{children}</>;
}

function GuestButton() {
  const { startGuest, guestStarting, guestError } = useApp();
  // Guest visits make a real (temporary) account, so they get the bot check too.
  const bot = useTurnstile("guest");
  return (
    <>
      <button
        className="btn primary guest-btn"
        onClick={() => {
          const token = bot.token || undefined;
          bot.reset();
          void startGuest(token);
        }}
        disabled={guestStarting || !bot.ready}
      >
        {guestStarting ? "Opening the guest kitchen…" : "Explore as a guest. No sign up needed."}
      </button>
      {bot.widget}
      <TurnstileNote failed={bot.failed} />
      <p className="form-error" role="alert">{guestError ?? ""}</p>
    </>
  );
}

function Welcome() {
  return (
    <section className="page welcome">
      <div className="home-hero">
        <div className="intro">
          <p className="eyebrow">The family recipe book</p>
          <h1 className="page-title">Every recipe the family actually cooks.</h1>
          <p className="lede">
            Keep your family&apos;s recipes in one shared book, plan the week&apos;s meals, and get one grocery list built
            from the plan.
          </p>
          <div className="welcome-actions">
            <GuestButton />
            <div className="welcome-links">
              <Link className="btn" href="/login">Sign in</Link>
              <Link className="btn" href="/signup">Make an account</Link>
            </div>
            <p className="muted-note">
              As a guest you get your own copy of a sample family to try everything. Nobody else sees it, and it&apos;s
              deleted after 24 hours.
            </p>
          </div>
        </div>
        <div className="tonight">
          <Image src={heroImg} alt="A bowl of chicken biryani with cucumber raita on the side" fill priority sizes="(max-width: 900px) 100vw, 480px" />
        </div>
      </div>

      <ul className="offers">
        <li>
          <h2>A shared recipe book</h2>
          <p>Recipes are shared with everyone in your family, sorted into collections and searchable by ingredient.</p>
        </li>
        <li>
          <h2>A meal planner</h2>
          <p>Breakfast, main and salad for every day. Keep it to yourself, or sync it with someone in your family.</p>
        </li>
        <li>
          <h2>One grocery list</h2>
          <p>Built from the week&apos;s meals, scaled to your servings, with the same ingredient combined into one line.</p>
        </li>
      </ul>
    </section>
  );
}

function SignInPrompt({ page }: { page: "planner" | "groceries" }) {
  const what = page === "planner" ? "meal planner" : "grocery list";
  return (
    <section className="page gate-note">
      <h1 className="page-title">{page === "planner" ? "Meal planner" : "Groceries"}</h1>
      <p>Sign in to see your {what}, or look around as a guest first.</p>
      <div className="welcome-actions">
        <GuestButton />
        <div className="welcome-links">
          <Link className="btn" href={page === "planner" ? "/login?next=/calendar" : "/login?next=/groceries"}>Sign in</Link>
          <Link className="btn" href="/signup">Make an account</Link>
        </div>
      </div>
    </section>
  );
}
