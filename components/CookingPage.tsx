"use client";

// The rewards page: Cook of the month, the family scoreboard, my badges and my "Cooked by me" log.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { fmtShort, isoOf, MONTH_NAMES, parseIso } from "@/lib/dates";
import { deleteDish } from "@/lib/dishes";
import { KitchenError } from "@/lib/kitchen";
import { badgesFor, leaders, loadMyLog, loadMyTotals, loadScoreboard, LOG_PAGE, type Badge, type MyTotals, type Score } from "@/lib/rewards";
import type { Dish } from "@/lib/types";
import { useApp } from "./AppState";
import { Gate } from "./Gate";
import { Photo } from "./Photo";

export function CookingPage() {
  return (
    <Gate page="cooking">
      <Cooking />
    </Gate>
  );
}

const OFFLINE = "Check your connection and try again.";
const dishes = (n: number) => n + (n === 1 ? " dish" : " dishes");

function Cooking() {
  const { me, families, activeFamily, setActiveFamilyId, familyRecipes } = useApp();
  const [data, setData] = useState<{ family: string | null; scores: Score[]; totals: MyTotals; log: Dish[]; more: boolean } | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const myId = me?.id ?? "";
  const familyId = activeFamily?.id ?? null;
  // How much of the log is on show, so logging or deleting a dish doesn't fold it back up.
  const logSize = useRef(LOG_PAGE);

  // familyRecipes is a new list each time the kitchen reloads, which happens after every logged,
  // deleted or changed dish. So this page catches up with what was done in the recipe pop-up.
  useEffect(() => {
    if (!myId) return;
    let live = true;
    Promise.all([
      familyId ? loadScoreboard(familyId, isoOf(new Date())) : Promise.resolve([]),
      loadMyTotals(myId),
      loadMyLog(myId, 0, logSize.current),
    ]).then(
      ([scores, totals, log]) => {
        if (!live) return;
        setData({ family: familyId, scores, totals, log: log.dishes, more: log.more });
        setFailed(false);
      },
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [myId, familyId, familyRecipes, attempt]);

  if (!me) return null;
  const ready = data && data.family === familyId ? data : null;

  return (
    <section className="page cooking-page">
      <p className="eyebrow">{activeFamily?.name ?? "Your kitchen"}</p>
      <h1 className="page-title">Cooking</h1>
      <p className="lede">Log what you cook from any recipe with “I made this”. Dishes with a photo count on the family scoreboard.</p>

      {families.length > 1 && (
        <label className="field family-pick">
          Family
          <select value={familyId ?? ""} onChange={(e) => setActiveFamilyId(e.target.value)}>
            {families.map((f) => (
              <option key={f.id} value={f.id}>{f.name}</option>
            ))}
          </select>
        </label>
      )}

      {failed ? (
        <div className="empty">
          <p role="alert">Your cooking log didn&apos;t load. {OFFLINE}</p>
          <button
            className="btn"
            onClick={() => {
              setFailed(false);
              setAttempt(attempt + 1);
            }}
          >
            Try again
          </button>
        </div>
      ) : !ready ? (
        <p className="muted-note" role="status">Loading your cooking log…</p>
      ) : (
        <>
          {activeFamily ? (
            <Scoreboard scores={ready.scores} me={me.id} family={activeFamily.name} />
          ) : (
            <div className="empty">
              <p>You&apos;re not in a family right now. Join or start one to cook from its recipes and see its scoreboard.</p>
              <Link className="btn primary" href="/families">Start or join a family</Link>
            </div>
          )}
          <Badges badges={badgesFor(ready.totals, ready.scores, me.id, activeFamily?.name ?? "your family")} />
          <Log
            me={me.id}
            total={ready.totals.dishes}
            log={ready.log}
            more={ready.more}
            onMore={(next, more) => {
              logSize.current = ready.log.length + next.length;
              setData({ ...ready, log: [...ready.log, ...next], more });
            }}
          />
        </>
      )}
    </section>
  );
}

/** "Emily", "Emily and you", "Emily, Grandma Ruth and you" */
function names(list: Score[], me: string): string {
  const all = [...list.filter((s) => s.userId !== me).map((s) => s.name), ...(list.some((s) => s.userId === me) ? ["you"] : [])];
  const text = all.length < 2 ? (all[0] ?? "") : all.slice(0, -1).join(", ") + " and " + all[all.length - 1];
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function Scoreboard({ scores, me, family }: { scores: Score[]; me: string; family: string }) {
  const now = new Date();
  const month = MONTH_NAMES[now.getMonth()];
  const lastMonth = MONTH_NAMES[(now.getMonth() + 11) % 12];
  const won = leaders(scores, "lastMonth");
  const ahead = leaders(scores, "thisMonth");
  return (
    <section className="cook-block" aria-labelledby="scoreTitle">
      <h2 id="scoreTitle">Family scoreboard</h2>
      <div className="cook-months">
        <div className="cook-month won">
          <span>Cook of the month, {lastMonth}</span>
          <b>{won.length ? names(won, me) : "Nobody yet"}</b>
          <span>{won.length ? dishes(won[0].lastMonth) + " with a photo" + (won.length > 1 ? " each" : "") : "No dishes with a photo that month"}</span>
        </div>
        <div className="cook-month">
          <span>In the lead for {month}</span>
          <b>{ahead.length ? names(ahead, me) : "Nobody yet"}</b>
          <span>{ahead.length ? dishes(ahead[0].thisMonth) + " with a photo" + (ahead.length > 1 ? " each" : "") : "Add a photo of a dish to take the lead"}</span>
        </div>
      </div>
      <div className="score-wrap">
        <table className="scores">
          <caption className="sr-only">Dishes with a photo, for everyone in {family}</caption>
          <thead>
            <tr><th scope="col">Cook</th><th scope="col">{month}</th><th scope="col">All time</th></tr>
          </thead>
          <tbody>
            {scores.map((s) => (
              <tr key={s.memberId} className={s.userId === me ? "mine" : undefined}>
                <th scope="row">{s.userId === me ? "You" : s.name}</th>
                <td>{s.thisMonth}</td>
                <td>{s.allTime}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

const LINE = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const ICONS: Record<string, React.ReactNode> = {
  dish: <><path d="M4 11h16a8 8 0 0 1-16 0Z" /><path d="M9 7c0-2 2-2 2-4M14 7c0-2 2-2 2-4" /></>,
  photo: <><rect x="3" y="7" width="18" height="13" rx="3" /><path d="m8 7 1.5-3h5L16 7" /><circle cx="12" cy="13.5" r="3.5" /></>,
  week: <><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M3 10h18M8 3v4M16 3v4M9 15.5l2 2 4-4" /></>,
  crown: <path d="m4 18-1-11 5 4 4-7 4 7 5-4-1 11Z" />,
};

function Badges({ badges }: { badges: Badge[] }) {
  const earned = badges.filter((b) => b.have >= b.need).length;
  return (
    <section className="cook-block" aria-labelledby="badgesTitle">
      <h2 id="badgesTitle">Your badges</h2>
      <p className="muted-note">{earned} of {badges.length} earned</p>
      <ul className="badge-grid">
        {badges.map((b) => {
          const got = b.have >= b.need;
          return (
            <li key={b.key} className={got ? "got" : undefined}>
              <span className="medal" aria-hidden="true">
                {ICONS[b.icon] ? <svg width="24" height="24" viewBox="0 0 24 24" {...LINE}>{ICONS[b.icon]}</svg> : b.icon}
              </span>
              <b>{b.name}</b>
              <span>{b.how}</span>
              <span className="badge-state">{got ? "Earned" : b.need > 1 ? `${b.have} of ${b.need}` : "Not yet"}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Log({ me, total, log, more, onMore }: {
  me: string;
  total: number;
  log: Dish[];
  more: boolean;
  onMore: (next: Dish[], more: boolean) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement | null>(null);

  async function showMore() {
    setBusy(true);
    setError(null);
    try {
      const next = await loadMyLog(me, log.length);
      onMore(next.dishes, next.more);
    } catch {
      setError("The rest didn't load. " + OFFLINE);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="cook-block" aria-labelledby="logTitle">
      <h2 id="logTitle" ref={heading} tabIndex={-1}>Cooked by me{total ? ` (${total})` : ""}</h2>
      {!log.length ? (
        <div className="empty">
          <p>Nothing logged yet. Open a recipe you&apos;ve cooked and choose “I made this”.</p>
          <Link className="btn primary" href="/">See the recipes</Link>
        </div>
      ) : (
        <ul className="cook-log">
          {log.map((d) => (
            <LogItem key={d.id} dish={d} onDeleted={() => heading.current?.focus({ preventScroll: true })} />
          ))}
        </ul>
      )}
      <p className="form-error" role="alert">{error ?? ""}</p>
      {more && <button className="btn" disabled={busy} onClick={showMore}>{busy ? "Loading…" : "Show more"}</button>}
    </section>
  );
}

function LogItem({ dish: d, onDeleted }: { dish: Dish; onDeleted: () => void }) {
  const { recipeById, setOverlay, reload, toast } = useApp();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The recipe may have been deleted, or be in a family I've left.
  const recipe = d.recipeId ? recipeById(d.recipeId) : undefined;
  const day = fmtShort(parseIso(d.on)) + ", " + d.on.slice(0, 4);

  async function remove() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await deleteDish(d);
    } catch (e) {
      setBusy(false);
      return setError(e instanceof KitchenError && e.message === "gone" ? "This dish may already be gone. Refresh the page." : "That didn't delete. " + OFFLINE);
    }
    onDeleted();
    toast("Removed from your log.");
    await reload(); // its photo may have been a cover
  }

  return (
    <li>
      <div className="log-photo">
        {d.photo ? <Photo src={d.photo} alt="" fill sizes="88px" /> : <span aria-hidden="true">{d.title.charAt(0)}</span>}
      </div>
      <div className="log-text">
        {recipe ? (
          <button className="log-title" onClick={() => setOverlay({ kind: "recipe", recipeId: recipe.id })}>{recipe.title}</button>
        ) : (
          <b className="log-title">{d.title}</b>
        )}
        <time dateTime={d.on}>{day}</time>
        {asking ? (
          <div className="dish-ask">
            <p>{d.photo ? "Delete this dish and its photo?" : "Delete this dish?"}</p>
            <div className="draft-buttons">
              <button className="btn small" autoFocus disabled={busy} onClick={() => setAsking(false)}>Keep it</button>
              <button className="btn small danger" disabled={busy} onClick={remove}>{busy ? "Deleting…" : "Delete"}</button>
            </div>
          </div>
        ) : (
          <div className="comment-tools">
            {!d.photoPath && recipe && (
              <button onClick={() => setOverlay({ kind: "cooked", recipeId: recipe.id, dishId: d.id })}>
                Add photo<span className="sr-only"> to {d.title}, {day}</span>
              </button>
            )}
            <button onClick={() => setAsking(true)}>Delete<span className="sr-only"> {d.title}, {day}</span></button>
          </div>
        )}
        <p className="form-error" role="alert">{error ?? ""}</p>
      </div>
    </li>
  );
}
