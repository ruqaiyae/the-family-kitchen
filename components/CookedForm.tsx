"use client";

// "I made this": log that you cooked a recipe, with a photo if you took one. Also used to add a
// photo later to a dish logged without one.
import { useEffect, useState } from "react";
import { addDays, isoOf } from "@/lib/dates";
import { shrinkPhoto } from "@/lib/dishPhotos";
import { addDishPhoto, logDish } from "@/lib/dishes";
import { KitchenError } from "@/lib/kitchen";
import type { Recipe } from "@/lib/types";
import { useApp } from "./AppState";
import { Photo } from "./Photo";

type Pic = { blob: Blob; url: string };

export function CookedForm({ recipe: r, dishId }: { recipe: Recipe; dishId?: string }) {
  const { me, today, families, setOverlay, reload, toast } = useApp();
  const family = families.find((f) => f.id === r.familyId);
  const [day, setDay] = useState(isoOf(today));
  const [pic, setPic] = useState<Pic | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const back = () => setOverlay({ kind: "recipe", recipeId: r.id });

  // The preview lives in the browser's memory until it's let go.
  useEffect(() => () => void (pic && URL.revokeObjectURL(pic.url)), [pic]);

  if (!me || !family) return null;

  async function choose(e: React.ChangeEvent<HTMLInputElement>) {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    setError(null);
    setPreparing(true);
    const blob = await shrinkPhoto(file);
    input.value = ""; // so the same photo can be chosen again after removing it
    setPreparing(false);
    if (!blob) return setError("That file couldn't be opened as a photo. Try a JPEG or PNG.");
    setPic({ blob, url: URL.createObjectURL(blob) });
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (busy || preparing || !me) return;
    if (dishId && !pic) return setError("Choose a photo first.");
    if (!day) return setError("Choose the day you made it.");
    setBusy(true);
    setError(null);
    try {
      if (dishId && pic) await addDishPhoto(dishId, r.familyId, me.id, pic.blob);
      else await logDish(r.id, r.familyId, me.id, day, pic?.blob ?? null);
    } catch (err) {
      setBusy(false);
      return setError(explain(err, me.isGuest));
    }
    await reload(); // the photo may be the recipe's new cover
    back();
    toast(dishId ? "Photo added." : pic ? "Nice work! Your photo is on the recipe." : "Nice work! " + r.title + " is logged.");
  }

  return (
    <form className="sheet cooked-form" onSubmit={save} noValidate>
      <h2 id="cookedTitle">{dishId ? "Add your photo" : "I made this"}</h2>
      <p className="sub">{r.title}</p>
      {!dishId && (
        <label className="field">
          When did you make it?
          <input type="date" value={day} min={isoOf(addDays(today, -30))} max={isoOf(today)} onChange={(e) => setDay(e.target.value)} disabled={busy} />
        </label>
      )}
      {pic && (
        <div className="cooked-preview">
          <Photo src={pic.url} alt="Your photo, as it will be saved" fill />
        </div>
      )}
      <label className="field">
        {pic ? "Choose a different photo" : dishId ? "Your photo" : "Add a photo (optional)"}
        <input className="file-pick" type="file" accept="image/*" onChange={choose} disabled={busy || preparing} aria-describedby="cookedNote" />
      </label>
      <p className="muted-note" id="cookedNote">
        Everyone in {family.name} can see it. We make it smaller first, which also removes where it was taken.
        {!dishId && " Only dishes with a photo count on the family scoreboard."}
        {me.isGuest && " Guests can add up to 3 photos."}
      </p>
      <p className="muted-note" role="status">{preparing ? "Getting your photo ready…" : ""}</p>
      <p className="form-error" role="alert">{error ?? ""}</p>
      <div className="confirm-actions">
        <button type="button" className="btn" onClick={back} disabled={busy} autoFocus>Cancel</button>
        {pic && !dishId && <button type="button" className="btn" onClick={() => setPic(null)} disabled={busy}>Remove photo</button>}
        <button className="btn primary" disabled={busy || preparing}>{busy ? "Saving…" : "Save"}</button>
      </div>
    </form>
  );
}

function explain(err: unknown, guest: boolean): string {
  const why = err instanceof KitchenError ? err.message : "";
  if (why === "photo_limit") {
    return guest
      ? "Guests can add up to 3 photos, and you've added them all. You can still log the dish without one."
      : "You've added as many photos as you can for today. You can still log the dish without one, and add the photo tomorrow.";
  }
  if (why === "already_logged") return "You've already logged this recipe for that day. Choose another day, or go back and add a photo to that one.";
  if (why === "bad_day") return "Choose a day in the last 30 days.";
  if (why === "recipe_gone" || why === "dish_gone") return "This can't be saved. The recipe or dish may have been removed.";
  if (why === "has_photo") return "This dish already has a photo.";
  return "That didn't save. Check your connection and try again.";
}
