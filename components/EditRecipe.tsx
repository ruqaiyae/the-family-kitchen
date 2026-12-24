"use client";

// Correct a recipe after it's been saved. Only the person who added it sees the Edit button, and
// the database refuses changes from anyone else.
import { useEffect, useRef, useState } from "react";
import { collectionsOf } from "@/lib/data";
import { createClient } from "@/lib/supabase/client";
import type { Recipe } from "@/lib/types";
import { useApp } from "./AppState";
import { RecipeFields, useRecipeForm } from "./RecipeFields";

export function EditRecipe({ recipe: r }: { recipe: Recipe }) {
  const { setOverlay, familyRecipes, reload, toast } = useApp();
  const form = useRecipeForm(r);
  const [description, setDescription] = useState(r.description);
  const [healthy, setHealthy] = useState(r.healthy);
  const [complete, setComplete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement | null>(null);

  // Some notes describe a gap the boxes can't show ("it doesn't say how much oil"). When every box
  // is filled, only the person can say whether that gap is closed.
  const askComplete = form.fields.incomplete && !form.gaps;
  const fields = {
    ...form.fields,
    ...(askComplete && complete ? { incomplete: false, missing_note: null } : {}),
    description: description.trim().slice(0, 1000),
    healthy,
  };
  // What's in the boxes, not what would be saved: "abc" typed under Serves is a change too.
  const typed = JSON.stringify([
    form.title, form.servings, form.minutes, form.cuisine, form.collection, form.mealType, description, healthy, complete, form.steps,
    form.rows.map((x) => [x.key, x.amount, x.name, x.category, x.unsure]), form.fields.missing_note,
  ]);
  const [untouched] = useState(typed);
  const changed = typed !== untouched;

  const back = () => setOverlay({ kind: "recipe", recipeId: r.id });
  const cancel = () => {
    if (busy) return;
    if (changed) setConfirmLeave(true);
    else back();
  };

  useEffect(() => heading.current?.focus(), []);

  // Escape works like Cancel, so it can't throw changes away without asking.
  const onEscape = useRef(cancel);
  useEffect(() => {
    onEscape.current = cancel;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onEscape.current();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  // Closing or reloading the tab with unsaved changes asks first.
  useEffect(() => {
    if (!changed) return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [changed]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!changed) return back();
    setConfirmLeave(false);
    const problem = form.check();
    setError(problem);
    if (problem) return;
    setBusy(true);
    // The access rules turn a change that isn't allowed into "no rows changed", so check for the row.
    const { data, error: err } = await createClient().from("recipes").update(fields).eq("id", r.id).select("id");
    if (err || !data?.length) {
      setBusy(false);
      setError(err ? "That didn't save. Check your connection and try again." : "This recipe can't be changed any more. It may have been removed.");
      return;
    }
    await reload();
    toast("Recipe updated.");
    back();
  }

  return (
    <form className="sheet edit-sheet draft" onSubmit={save} noValidate>
      <h2 id="editTitle" ref={heading} tabIndex={-1}>Edit recipe</h2>
      {form.fields.missing_note && <p className="draft-note">{form.fields.missing_note}</p>}
      {askComplete && (
        <label className="check-field">
          <input type="checkbox" checked={complete} onChange={(e) => setComplete(e.target.checked)} />
          I&apos;ve filled in what was missing, so this recipe is complete now
        </label>
      )}
      <RecipeFields form={form} collections={collectionsOf(familyRecipes)} nameMissing={!!error && !form.fields.title} />
      <label className="field">
        About this recipe
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} maxLength={1000} />
      </label>
      <label className="check-field">
        <input type="checkbox" checked={healthy} onChange={(e) => setHealthy(e.target.checked)} />
        Show under &quot;Healthy only&quot;
      </label>
      <div className="edit-bar">
        <p className="form-error" role="alert">{error ?? ""}</p>
        {confirmLeave ? (
          <>
            <p role="alert">Leave without saving your changes?</p>
            <div className="draft-buttons">
              <button type="button" className="btn primary" autoFocus onClick={() => setConfirmLeave(false)}>Keep editing</button>
              <button type="button" className="btn danger" onClick={back}>Discard changes</button>
            </div>
          </>
        ) : (
          <div className="draft-buttons">
            <button className="btn primary" disabled={busy}>{busy ? "Saving…" : "Save changes"}</button>
            <button type="button" className="btn" onClick={cancel} disabled={busy}>Cancel</button>
          </div>
        )}
      </div>
    </form>
  );
}
