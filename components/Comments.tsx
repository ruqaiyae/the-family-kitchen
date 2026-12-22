"use client";

// Comments under a recipe. Everyone in the recipe's family can read and add them; you can edit or
// delete only your own. The database enforces both.
import { useEffect, useRef, useState } from "react";
import { MONTH_NAMES } from "@/lib/dates";
import * as db from "@/lib/kitchen";
import type { Recipe, RecipeComment } from "@/lib/types";
import { useApp } from "./AppState";

const MAX = 2000;
const OFFLINE = "Check your connection and try again.";
const isGone = (e: unknown) => e instanceof db.KitchenError && e.message === "gone";

// Comments typed but not posted, so closing the recipe by accident doesn't lose them. Kept per
// person and recipe, and only until the page is closed.
const unsent = new Map<string, string>();

function fmtDate(at: string) {
  const d = new Date(at);
  return `${MONTH_NAMES[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

export function Comments({ recipe }: { recipe: Recipe }) {
  const { me, families } = useApp();
  const family = families.find((f) => f.id === recipe.familyId);
  // Someone who only shares a planner can open the recipe, but its comments belong to the family.
  if (!me || !family) return null;
  return <CommentList recipeId={recipe.id} me={me.id} familyName={family.name} />;
}

function CommentList({ recipeId, me, familyName }: { recipeId: string; me: string; familyName: string }) {
  const [comments, setComments] = useState<RecipeComment[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const draftKey = me + ":" + recipeId;
  const [body, setBody] = useState(() => unsent.get(draftKey) ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement | null>(null);

  useEffect(() => {
    let live = true;
    db.loadComments(recipeId).then(
      (c) => live && setComments(c),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [recipeId, attempt]);

  function type(text: string) {
    setBody(text);
    unsent.set(draftKey, text);
  }

  async function post(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    const text = body.trim();
    if (!text) return setError("Write a comment first.");
    setBusy(true);
    setError(null);
    try {
      const added = await db.addComment(recipeId, me, text);
      unsent.delete(draftKey);
      setBody("");
      setComments((c) => [...(c ?? []), added]);
      heading.current?.focus({ preventScroll: true });
    } catch (err) {
      setError(isGone(err) ? "You can't comment on this recipe any more. It may have been removed." : "That didn't post. " + OFFLINE);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="comments" aria-labelledby="commentsTitle">
      <h3 id="commentsTitle" ref={heading} tabIndex={-1}>
        Comments{comments?.length ? ` (${comments.length})` : ""}
      </h3>
      {failed ? (
        <div className="comments-state">
          <p role="alert">The comments didn&apos;t load.</p>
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
      ) : !comments ? (
        <p className="comments-state" role="status">Loading comments…</p>
      ) : (
        <>
          {comments.length ? (
            <ul>
              {comments.map((c) => (
                <CommentItem
                  key={c.id}
                  comment={c}
                  mine={c.authorId === me}
                  onEdited={(text) => setComments((all) => all && all.map((x) => (x.id === c.id ? { ...x, body: text, edited: true } : x)))}
                  onDeleted={() => {
                    setComments((all) => all && all.filter((x) => x.id !== c.id));
                    heading.current?.focus({ preventScroll: true });
                  }}
                />
              ))}
            </ul>
          ) : (
            <p className="comments-state">No comments yet. Add a tip, or what you&apos;d change next time.</p>
          )}
          <form onSubmit={post} noValidate>
            <label className="field">
              Add a comment
              <textarea value={body} onChange={(e) => type(e.target.value)} rows={3} maxLength={MAX} aria-describedby="commentsWho" />
            </label>
            <p className="form-error" role="alert">{error ?? ""}</p>
            <div className="comments-post">
              <button className="btn primary" disabled={busy}>{busy ? "Posting…" : "Post comment"}</button>
              <span id="commentsWho">Everyone in {familyName} can see comments.</span>
            </div>
          </form>
        </>
      )}
    </section>
  );
}

function CommentItem({ comment: c, mine, onEdited, onDeleted }: {
  comment: RecipeComment;
  mine: boolean;
  onEdited: (text: string) => void;
  onDeleted: () => void;
}) {
  const [mode, setMode] = useState<"read" | "edit" | "delete">("read");
  const [text, setText] = useState(c.body);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const item = useRef<HTMLLIElement | null>(null);

  function show(next: typeof mode) {
    setMode(next);
    setError(null);
    if (next === "edit") setText(c.body);
    if (next === "read") item.current?.focus({ preventScroll: true });
  }

  async function run(work: () => Promise<void>, done: () => void, what: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await work();
      done();
    } catch (err) {
      setError(isGone(err) ? "This comment can't be changed any more. It may have been removed." : what + " " + OFFLINE);
    } finally {
      setBusy(false);
    }
  }

  function save(e: React.FormEvent) {
    e.preventDefault();
    const next = text.trim();
    if (!next) return setError("Write something, or delete the comment instead.");
    if (next === c.body) return show("read");
    void run(() => db.editComment(c.id, next), () => {
      onEdited(next);
      show("read");
    }, "That didn't save.");
  }

  return (
    <li
      ref={item}
      tabIndex={-1}
      onKeyDown={(e) => {
        // Escape backs out of editing or deleting the comment, without closing the whole recipe.
        if (e.key !== "Escape" || mode === "read") return;
        e.nativeEvent.stopImmediatePropagation();
        if (!busy) show("read");
      }}
    >
      <p className="comment-by">
        <b>{mine ? "You" : c.author}</b> <time dateTime={c.at}>{fmtDate(c.at)}</time>
        {c.edited && " (edited)"}
      </p>
      {mode === "edit" ? (
        <form onSubmit={save} noValidate>
          <textarea aria-label="Edit your comment" value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={MAX} autoFocus />
          <p className="form-error" role="alert">{error ?? ""}</p>
          <div className="draft-buttons">
            <button className="btn small primary" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
            <button type="button" className="btn small" disabled={busy} onClick={() => show("read")}>Cancel</button>
          </div>
        </form>
      ) : (
        <>
          <p className="comment-body">{c.body}</p>
          {mode === "delete" ? (
            <>
              <p className="form-error" role="alert">{error ?? "Delete this comment?"}</p>
              <div className="draft-buttons">
                <button className="btn small" disabled={busy} autoFocus onClick={() => show("read")}>Keep it</button>
                <button className="btn small danger" disabled={busy} onClick={() => run(() => db.deleteComment(c.id), onDeleted, "That didn't delete.")}>
                  {busy ? "Deleting…" : "Delete"}
                </button>
              </div>
            </>
          ) : (
            mine && (
              <div className="comment-tools">
                <button onClick={() => show("edit")}>Edit<span className="sr-only"> comment</span></button>
                <button onClick={() => show("delete")}>Delete<span className="sr-only"> comment</span></button>
              </div>
            )
          )}
        </>
      )}
    </li>
  );
}
