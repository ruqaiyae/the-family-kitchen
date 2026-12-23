"use client";

// Connecting Muse: the steps, the "allow this?" screen, and the list of connected apps.
import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useApp } from "./AppState";

function CopyBox({ value, label }: { value: string; label: string }) {
  const [note, setNote] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setNote("Copied");
    } catch {
      setNote("Your browser didn't let us copy. Select the text and copy it yourself.");
    }
    setTimeout(() => setNote(""), 4000);
  }
  return (
    <div className="copy-box">
      <p>{value}</p>
      <button type="button" className="btn small" onClick={copy}>
        Copy<span className="sr-only"> {label}</span>
      </button>
      <span role="status" className="muted-note">{note}</span>
    </div>
  );
}

export function ConnectSteps({ address }: { address: string }) {
  return (
    <ol className="muse-steps">
      <li>
        <p>Send this to Muse:</p>
        <CopyBox
          label="the message that connects Muse"
          value={`Create a Custom Connector named The Family Kitchen for the remote MCP server at ${address} using Streamable HTTP with OAuth authentication. Start the sign-in so I can approve the connection.`}
        />
      </li>
      <li>
        <p>Muse opens a page on this site. Check what it asks for, then choose Allow.</p>
      </li>
      <li>
        <p>In a new chat, send this, with your own collection&apos;s name:</p>
        <CopyBox
          label="the message that saves recipes"
          value={'Save all the recipes from my Instagram saved collection "Dinner ideas" to The Family Kitchen. Skip posts I\'ve already added. Send them in batches of up to 20, and keep going until you\'ve covered the whole collection.'}
        />
      </li>
      <li>
        <p>
          They&apos;re saved straight to your <Link href="/">recipes</Link>. Any with something missing are marked
          Incomplete. Open one and choose Edit to fill it in.
        </p>
      </li>
    </ol>
  );
}

/** For people in several families: which one gets the recipes Muse sends. */
export function MuseFamily() {
  const { families } = useApp();
  const [choice, setChoice] = useState<string | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "saving" | "saved" | "failed">("loading");
  const several = families.length > 1;

  useEffect(() => {
    if (!several) return;
    let live = true;
    createClient().from("muse_family").select("family_id").maybeSingle().then(({ data, error }) => {
      if (!live) return;
      setChoice(data?.family_id ?? "");
      setState(error ? "failed" : "ready");
    });
    return () => {
      live = false;
    };
  }, [several]);

  async function choose(id: string) {
    const before = choice;
    setChoice(id);
    setState("saving");
    const { error } = await createClient().from("muse_family").upsert({ family_id: id });
    if (error) setChoice(before);
    setState(error ? "failed" : "saved");
  }

  if (!several) return null;
  const known = families.some((f) => f.id === choice);
  return (
    <div className="muse-family">
      <label className="field">
        Save Muse&apos;s recipes to
        <select value={known ? choice! : ""} disabled={state === "loading" || state === "saving"} onChange={(e) => void choose(e.target.value)}>
          {!known && <option value="" disabled>{state === "loading" ? "Loading…" : "Choose a family"}</option>}
          {families.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
        </select>
      </label>
      <p className="muted-note" role="status">
        {state === "failed" ? "That didn't work. Check your connection and choose again."
          : state === "saved" ? "Saved."
          : state === "ready" && !known ? "You're in more than one family, so choose one before Muse sends anything."
          : ""}
      </p>
    </div>
  );
}

type AppGrant = { id: string; name: string; since: string };

export function ConnectedApps() {
  const [apps, setApps] = useState<AppGrant[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [asking, setAsking] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    createClient()
      .auth.oauth.listGrants()
      .then(({ data, error }) => {
        if (!live) return;
        if (error) setFailed(true);
        else setApps(data.map((g) => ({ id: g.client.id, name: g.client.name || "An app with no name", since: g.granted_at })));
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [attempt]);

  async function disconnect(id: string) {
    setBusy(true);
    setError(null);
    const { error } = await createClient().auth.oauth.revokeGrant({ clientId: id }).catch(() => ({ error: true }));
    setBusy(false);
    if (error) return setError("That didn't disconnect. Check your connection and try again.");
    setAsking(null);
    setApps((all) => all && all.filter((a) => a.id !== id));
  }

  return (
    <section className="connected" aria-labelledby="connectedTitle">
      <h2 id="connectedTitle">Connected now</h2>
      {failed ? (
        <div className="draft-buttons">
          <p role="alert">We couldn&apos;t check what&apos;s connected.</p>
          <button
            type="button"
            className="btn small"
            onClick={() => {
              setFailed(false);
              setAttempt(attempt + 1);
            }}
          >
            Try again
          </button>
        </div>
      ) : !apps ? (
        <p className="muted-note" role="status">Checking…</p>
      ) : !apps.length ? (
        <p className="muted-note" role="status">Nothing is connected to your account.</p>
      ) : (
        <ul>
          {apps.map((a) => (
            <li key={a.id}>
              <span>
                <b>{a.name}</b>
                <span className="muted-note">
                  Since {new Date(a.since).toLocaleDateString("en", { year: "numeric", month: "long", day: "numeric" })}
                </span>
              </span>
              {asking === a.id ? (
                <span className="draft-buttons">
                  <button type="button" className="btn small" autoFocus disabled={busy} onClick={() => setAsking(null)}>Keep it</button>
                  <button type="button" className="btn small danger" disabled={busy} onClick={() => disconnect(a.id)}>
                    {busy ? "Disconnecting…" : "Yes, disconnect"}
                  </button>
                </span>
              ) : (
                <button type="button" className="btn small" onClick={() => setAsking(a.id)}>
                  Disconnect<span className="sr-only"> {a.name}</span>
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="form-error" role="alert">{error ?? ""}</p>
    </section>
  );
}

/** Where an app's answer goes. Only web addresses: never a link that could run code. */
function safeReturn(url: string): boolean {
  if (!URL.canParse(url)) return false;
  const u = new URL(url);
  return u.protocol === "https:" || (u.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname));
}

const EXPIRED = "This request has run out or was already used. Go back to Muse and start again.";

export function ApproveApp({ id, who }: { id: string; who: string }) {
  const [app, setApp] = useState<{ name: string; host: string } | null>(null);
  const [busy, setBusy] = useState<"allow" | "refuse" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    createClient()
      .auth.oauth.getAuthorizationDetails(id)
      .then(({ data, error }) => {
        if (!live) return;
        if (error || !data) return setError(error?.status && error.status < 500 ? EXPIRED : "We couldn't load this request. Refresh the page to try again.");
        if (!("authorization_id" in data)) {
          // Already allowed before, so Supabase sends the person straight back.
          if (safeReturn(data.redirect_url)) window.location.replace(data.redirect_url);
          else setError(EXPIRED);
          return;
        }
        if (!safeReturn(data.redirect_uri)) return setError("This app wants to be sent somewhere that isn't a safe web address, so it can't connect.");
        setApp({ name: data.client.name?.trim().slice(0, 60) || "An app with no name", host: new URL(data.redirect_uri).host });
      })
      .catch(() => live && setError("We couldn't load this request. Refresh the page to try again."));
    return () => {
      live = false;
    };
  }, [id]);

  async function answer(choice: "allow" | "refuse") {
    if (busy) return;
    setBusy(choice);
    setError(null);
    const { oauth } = createClient().auth;
    const { data, error } = await (choice === "allow"
      ? oauth.approveAuthorization(id, { skipBrowserRedirect: true })
      : oauth.denyAuthorization(id, { skipBrowserRedirect: true })
    ).catch(() => ({ data: null, error: null }));
    if (data && safeReturn(data.redirect_url)) {
      window.location.assign(data.redirect_url);
      return;
    }
    setBusy(null);
    setError(error?.status && error.status < 500 ? EXPIRED : "That didn't go through. Check your connection and try again.");
  }

  if (!app) {
    return (
      <>
        <h1>Allow this connection?</h1>
        {error ? <p className="form-error" role="alert">{error}</p> : <p className="muted-note" role="status">Checking who&apos;s asking…</p>}
      </>
    );
  }
  return (
    <>
      <h1>Allow this connection?</h1>
      <p className="lede approve-who">
        An app calling itself <strong>{app.name}</strong> wants to connect to your account, {who}.
      </p>
      <h2>It will be able to</h2>
      <ul className="approve-list">
        <li>Add recipes from Instagram to your family&apos;s recipe book</li>
        <li>Check which Instagram posts you&apos;ve already added</li>
        <li>See your account&apos;s name and email address</li>
      </ul>
      <h2>It won&apos;t be able to</h2>
      <ul className="approve-list">
        <li>See the recipes you already have, or your comments, planner or grocery list</li>
        <li>See anyone else in your family</li>
        <li>Change or delete anything</li>
      </ul>
      <p className="form-note approve-who">
        You&apos;ll be sent to <strong>{app.host}</strong>. Allow this only if you just started it yourself in Muse. You can
        disconnect at any time.
      </p>
      <p className="form-error" role="alert">{error ?? ""}</p>
      <div className="confirm-actions">
        <button type="button" className="btn" disabled={!!busy} onClick={() => answer("refuse")}>
          {busy === "refuse" ? "Refusing…" : "Don't allow"}
        </button>
        <button type="button" className="btn primary" disabled={!!busy} onClick={() => answer("allow")}>
          {busy === "allow" ? "Connecting…" : "Allow"}
        </button>
      </div>
    </>
  );
}
