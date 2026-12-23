"use client";

// The boxes for a recipe's name, servings, ingredients and steps, shared by drafts being reviewed
// and saved recipes being edited, so both keep amounts exactly and list what's missing the same way.
import { useId, useState } from "react";
import { SLOTS } from "@/lib/data";
import { asFraction } from "@/lib/grocery";
import { missingFrom, splitAmount, type DraftIngredient } from "@/lib/importCheck";
import type { Category, SlotKey } from "@/lib/types";

const AISLES: Category[] = ["Produce", "Protein", "Dairy", "Bakery", "Pantry"];
export const NEEDS_NAME = "Give the recipe a name first.";

type IngRow = { key: number; name: string; amount: string; category: Category; missing: boolean; unsure: boolean; was?: { amount: string; ing: DraftIngredient } };

let nextKey = 1;

/** The amount exactly as stored, so saving without edits never changes it: "1/4", never "0.3". */
function exactQty(q: number): string {
  if (q === Math.round(q)) return String(q);
  return asFraction(q, 0.0015) ?? String(q);
}

function toRows(ings: DraftIngredient[]): IngRow[] {
  return ings.map((i) => {
    const amount = i.qty !== null ? exactQty(i.qty) + (i.unit ? " " + i.unit : "") : i.amountText ?? "";
    return { key: nextKey++, name: i.name, amount, category: i.category, missing: !!i.missing, unsure: !!i.unsure, was: { amount, ing: i } };
  });
}

function fromRows(rows: IngRow[]): DraftIngredient[] {
  return rows
    .filter((r) => r.name.trim())
    .map((r) => {
      const amount = r.amount.trim();
      // An amount nobody touched is saved exactly as it was, not read again from its text.
      const was = r.was?.amount === r.amount ? r.was.ing : null;
      const split = was ? { qty: was.qty, unit: was.unit, amountText: was.amountText ?? "" } : amount ? splitAmount(amount) : { qty: null, unit: "", amountText: "" };
      // Still missing only if the source left it out and nobody has filled it in.
      return { name: r.name.trim().slice(0, 80), category: r.category, ...split, ...(r.missing && !amount ? { missing: true } : {}), ...(r.unsure ? { unsure: true } : {}) };
    });
}

function numOrNull(s: string, max: number): number | null {
  const n = Number(s);
  return s.trim() && Number.isInteger(n) && n >= 1 && n <= max ? n : null;
}

export type RecipeStart = {
  title: string;
  servings: number | null;
  minutes: number | null;
  cuisine: string;
  collection: string;
  mealType: SlotKey | null;
  ingredients: DraftIngredient[];
  steps: string[];
  incomplete: boolean;
  missingNote: string | null;
};

/** What's typed into the boxes, and the same thing ready to save (`fields`, named as in the database). */
export function useRecipeForm(start: RecipeStart) {
  const [title, setTitle] = useState(start.title);
  const [servings, setServings] = useState(start.servings?.toString() ?? "");
  const [minutes, setMinutes] = useState(start.minutes?.toString() ?? "");
  const [cuisine, setCuisine] = useState(start.cuisine);
  const [collection, setCollection] = useState(start.collection);
  const [mealType, setMealType] = useState<SlotKey | "">(start.mealType ?? "");
  const [rows, setRows] = useState<IngRow[]>(() => toRows(start.ingredients));
  const [steps, setSteps] = useState<string[]>(start.steps);
  const [unsureSteps, setUnsureSteps] = useState<string[]>(() =>
    (start.missingNote?.match(/Check in the video: .*?\bsteps? ([\d, ]+)\.$/)?.[1].split(", ") ?? []).flatMap((n) => start.steps[Number(n) - 1]?.trim() ?? []),
  );
  const nameId = useId();

  const ingredients = fromRows(rows);
  const cleanSteps = steps.map((s) => s.trim()).filter(Boolean);
  const sv = numOrNull(servings, 50);
  const mins = numOrNull(minutes, 1440);
  // Keep what the check noticed about servings ("it gives a range", "it says Makes 8 pancakes").
  const hint = {
    servingsRange: !!start.missingNote?.includes("it gives a range"),
    yieldText: start.missingNote?.match(/number of servings \(it says "(.*?)"\)/)?.[1],
    video: /Not clear from the video: |Check in the video: /.test(start.missingNote ?? ""),
    // Steps are remembered by their words, so moving or removing others doesn't lose the mark.
    unsureSteps: cleanSteps.flatMap((s, i) => (unsureSteps.includes(s) ? [i + 1] : [])),
  };
  // The note updates as the recipe is filled in. Until a gap is filled (or made), the note it came
  // with stays, so fixing a typo never rewrites what someone else wrote about it.
  const now = missingFrom({ title: title.trim() || null, servings: sv, minutes: mins, ingredients, steps: cleanSteps }, hint);
  const [atStart] = useState(now.missingNote);
  const status = now.missingNote === atStart ? { incomplete: start.incomplete, missingNote: start.missingNote } : now;

  const servingsBad = servings.trim() !== "" && sv === null;
  const minutesBad = minutes.trim() !== "" && mins === null;

  const fields = {
    title: title.trim().slice(0, 140) || null,
    servings: sv,
    minutes: mins,
    cuisine: cuisine.trim().slice(0, 40) || null,
    collection: collection.trim().slice(0, 60) || null,
    meal_type: mealType || null,
    ingredients,
    steps: cleanSteps,
    incomplete: status.incomplete,
    missing_note: status.missingNote,
  };

  /** What stops this from being saved, if anything. */
  function check(): string | null {
    if (!title.trim()) {
      document.getElementById(nameId)?.focus();
      return NEEDS_NAME;
    }
    if (servingsBad) return "Servings should be a whole number from 1 to 50.";
    if (minutesBad) return "Time should be in whole minutes, up to 1440.";
    return null;
  }

  function setRow(key: number, patch: Partial<IngRow>) {
    setRows((cur) => cur.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  return {
    title, setTitle, servings, setServings, minutes, setMinutes, cuisine, setCuisine, collection, setCollection,
    mealType, setMealType, rows, setRows, setRow, steps, setSteps, nameId, servingsBad, minutesBad, fields, check,
    /** Whether any box we can check is still empty. */
    gaps: now.incomplete,
    video: hint.video,
    isUnsureStep: (s: string) => !!s.trim() && unsureSteps.includes(s.trim()),
    stepIsRight: (s: string) => setUnsureSteps((cur) => cur.filter((x) => x !== s.trim())),
  };
}

/** Under something only one of the two readings of a video caught. */
function CheckVideo({ what, onRight }: { what: string; onRight: () => void }) {
  return (
    <p className="check-video">
      Check this in the video.{" "}
      <button type="button" onClick={onRight}>It&apos;s right<span className="sr-only">: {what}</span></button>
    </p>
  );
}

export function RecipeFields({ form: f, collections, nameMissing }: { form: ReturnType<typeof useRecipeForm>; collections: string[]; nameMissing: boolean }) {
  const uid = useId();
  return (
    <>
      <div className="draft-grid">
        <label className="field wide">
          Name
          <input id={f.nameId} value={f.title} onChange={(e) => f.setTitle(e.target.value)} maxLength={140} aria-invalid={nameMissing} />
        </label>
        <label className="field">
          Serves
          <input inputMode="numeric" value={f.servings} onChange={(e) => f.setServings(e.target.value)} aria-invalid={f.servingsBad} />
        </label>
        <label className="field">
          Minutes
          <input inputMode="numeric" value={f.minutes} onChange={(e) => f.setMinutes(e.target.value)} aria-invalid={f.minutesBad} />
        </label>
        <label className="field">
          Cuisine
          <input value={f.cuisine} onChange={(e) => f.setCuisine(e.target.value)} maxLength={40} />
        </label>
        <label className="field">
          Collection
          <input value={f.collection} onChange={(e) => f.setCollection(e.target.value)} maxLength={60} list={uid} placeholder="e.g. Dinners" />
          <datalist id={uid}>
            {collections.map((c) => <option key={c} value={c} />)}
          </datalist>
        </label>
        <label className="field">
          Meal
          <select value={f.mealType} onChange={(e) => f.setMealType(e.target.value as SlotKey | "")}>
            <option value="">Not set</option>
            {SLOTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
        </label>
      </div>

      <fieldset className="draft-section">
        <legend>Ingredients</legend>
        <ul className="ing-rows">
          {f.rows.map((r, i) => (
            <li key={r.key} className="ing-row">
              <label className="field">
                <span className="sr-only">Amount for ingredient {i + 1}</span>
                <input
                  value={r.amount}
                  onChange={(e) => f.setRow(r.key, { amount: e.target.value, unsure: false })}
                  maxLength={80}
                  placeholder={r.missing ? (f.video ? "Check video" : "Not given") : "Amount"}
                  className={r.missing && !r.amount.trim() ? "is-missing" : undefined}
                />
              </label>
              <label className="field">
                <span className="sr-only">Ingredient {i + 1}</span>
                <input value={r.name} onChange={(e) => f.setRow(r.key, { name: e.target.value })} placeholder="Ingredient" maxLength={80} />
              </label>
              <label className="field">
                <span className="sr-only">Aisle for ingredient {i + 1}</span>
                <select value={r.category} onChange={(e) => f.setRow(r.key, { category: e.target.value as Category })}>
                  {AISLES.map((a) => <option key={a}>{a}</option>)}
                </select>
              </label>
              <button type="button" className="icon-btn" aria-label={`Remove ${r.name || "ingredient " + (i + 1)}`} onClick={() => f.setRows((cur) => cur.filter((x) => x.key !== r.key))}>
                ×
              </button>
              {r.unsure && (
                <CheckVideo what={r.name || "ingredient " + (i + 1)} onRight={() => f.setRow(r.key, { unsure: false })} />
              )}
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="btn small"
          disabled={f.rows.length >= 100}
          onClick={() => f.setRows((cur) => [...cur, { key: nextKey++, name: "", amount: "", category: "Pantry", missing: false, unsure: false }])}
        >
          Add an ingredient
        </button>
      </fieldset>

      <fieldset className="draft-section">
        <legend>Steps</legend>
        <ol className="step-rows">
          {f.steps.map((s, i) => (
            <li key={i} className="step-row">
              <label className="field">
                <span className="sr-only">Step {i + 1}</span>
                <textarea value={s} rows={2} maxLength={2000} onChange={(e) => f.setSteps((cur) => cur.map((x, j) => (j === i ? e.target.value : x)))} />
              </label>
              <button type="button" className="icon-btn" aria-label={`Remove step ${i + 1}`} onClick={() => f.setSteps((cur) => cur.filter((_, j) => j !== i))}>
                ×
              </button>
              {f.isUnsureStep(s) && <CheckVideo what={"step " + (i + 1)} onRight={() => f.stepIsRight(s)} />}
            </li>
          ))}
        </ol>
        <button type="button" className="btn small" disabled={f.steps.length >= 60} onClick={() => f.setSteps((cur) => [...cur, ""])}>
          Add a step
        </button>
      </fieldset>
    </>
  );
}
