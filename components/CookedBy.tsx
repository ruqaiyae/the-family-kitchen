"use client";

// Everyone's versions of a recipe: who made it, when, and their photos. You can delete only your
// own; only the person who added the recipe chooses its cover. The database enforces both.
import { useEffect, useRef, useState } from "react";
import { fmtShort, parseIso } from "@/lib/dates";
import { deleteDish, loadDishes, setCover } from "@/lib/dishes";
import { KitchenError } from "@/lib/kitchen";
import type { Dish, Recipe } from "@/lib/types";
import { useApp } from "./AppState";
import { Photo } from "./Photo";

const fmtDay = (iso: string) => fmtShort(parseIso(iso)) + ", " + iso.slice(0, 4);

export function CookedBy({ recipe }: { recipe: Recipe }) {
  const { me, families } = useApp();
  // Someone who only shares a planner can open the recipe, but its photos belong to the family.
  if (!me || !families.some((f) => f.id === recipe.familyId)) return null;
  return <DishList recipe={recipe} me={me.id} />;
}

function DishList({ recipe: r, me }: { recipe: Recipe; me: string }) {
  const { setOverlay, reload, toast } = useApp();
  const [dishes, setDishes] = useState<Dish[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement | null>(null);
  const isAuthor = r.createdBy === me;

  useEffect(() => {
    let live = true;
    loadDishes(r.id).then(
      (d) => live && setDishes(d),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [r.id, attempt]);

  async function run(work: () => Promise<void>, done: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (e) {
      setBusy(false);
      return setError(
        e instanceof KitchenError && e.message === "gone"
          ? "That can't be changed any more. It may have been removed."
          : "That didn't save. Check your connection and try again.",
      );
    }
    await reload(); // the cover may have changed
    setBusy(false);
    setAsking(null);
    heading.current?.focus({ preventScroll: true });
    toast(done);
  }

  const remove = (d: Dish) =>
    run(async () => {
      await deleteDish(d);
      setDishes((all) => all && all.filter((x) => x.id !== d.id));
    }, "Removed.");

  const withPhoto = (dishes ?? []).filter((d) => d.photo);
  const without = (dishes ?? []).filter((d) => !d.photo);

  function tools(d: Dish) {
    const mine = d.cookId === me;
    const what = `${mine ? "your" : d.cook + "'s"} dish from ${fmtDay(d.on)}`;
    if (asking === d.id) {
      return (
        <div
          className="dish-ask"
          onKeyDown={(e) => {
            // Escape backs out of deleting, without closing the whole recipe.
            if (e.key !== "Escape") return;
            e.nativeEvent.stopImmediatePropagation();
            if (!busy) setAsking(null);
          }}
        >
          <p>{d.photo ? "Delete this dish and its photo?" : "Delete this dish?"}</p>
          <div className="draft-buttons">
            <button className="btn small" disabled={busy} autoFocus onClick={() => setAsking(null)}>Keep it</button>
            <button className="btn small danger" disabled={busy} onClick={() => remove(d)}>{busy ? "Deleting…" : "Delete"}</button>
          </div>
        </div>
      );
    }
    const canCover = isAuthor && !!d.photo && !d.samplePhoto && r.coverDish !== d.id;
    if (!canCover && !mine) return null;
    return (
      <div className="comment-tools">
        {canCover && (
          <button disabled={busy} onClick={() => run(() => setCover(r.id, d.id), "Cover changed.")}>
            Use as cover<span className="sr-only">: {what}</span>
          </button>
        )}
        {mine && !d.photo && (
          <button disabled={busy} onClick={() => setOverlay({ kind: "cooked", recipeId: r.id, dishId: d.id })}>
            Add photo<span className="sr-only"> to {what}</span>
          </button>
        )}
        {mine && (
          <button disabled={busy} onClick={() => setAsking(d.id)}>Delete<span className="sr-only"> {what}</span></button>
        )}
      </div>
    );
  }

  return (
    <section className="comments dishes" aria-labelledby="dishesTitle">
      <h3 id="dishesTitle" ref={heading} tabIndex={-1}>Our versions</h3>
      {failed ? (
        <div className="comments-state">
          <p role="alert">The family&apos;s photos didn&apos;t load.</p>
          <button
            className="btn small"
            onClick={() => {
              setFailed(false);
              setAttempt(attempt + 1);
            }}
          >
            Try again
          </button>
        </div>
      ) : !dishes ? (
        <p className="comments-state" role="status">Loading…</p>
      ) : !dishes.length ? (
        <p className="comments-state">Nobody has logged this one yet. Cooked it? Choose “I made this” to add yours.</p>
      ) : (
        <>
          {withPhoto.length > 0 && (
            <ul className="dish-grid">
              {withPhoto.map((d) => (
                <li key={d.id}>
                  <div className="dish-photo">
                    <Photo src={d.photo!} alt={`${r.title}, cooked by ${d.cookId === me ? "you" : d.cook}`} fill sizes="(max-width: 600px) 50vw, 240px" />
                    {r.coverDish === d.id && <span className="badge">Cover</span>}
                  </div>
                  <p className="comment-by"><b>{d.cookId === me ? "You" : d.cook}</b> <time dateTime={d.on}>{fmtDay(d.on)}</time></p>
                  {tools(d)}
                </li>
              ))}
            </ul>
          )}
          {without.length > 0 && (
            <ul>
              {without.map((d) => (
                <li key={d.id}>
                  <p className="comment-by"><b>{d.cookId === me ? "You" : d.cook}</b> made this on <time dateTime={d.on}>{fmtDay(d.on)}</time></p>
                  {tools(d)}
                </li>
              ))}
            </ul>
          )}
          {isAuthor && r.hasOwnPicture && r.coverDish && (
            <div>
              <button className="btn small" disabled={busy} onClick={() => run(() => setCover(r.id, null), "Cover changed.")}>Use the original picture as cover</button>
            </div>
          )}
        </>
      )}
      <p className="form-error" role="alert">{error ?? ""}</p>
    </section>
  );
}
