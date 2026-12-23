// The never-guess check. Gemini is told to copy only, but we don't take its word for it: this plain
// code compares what Gemini returned with the source text, and anything that isn't in the source
// is cleared. Whatever the source left out stays empty, and the draft is marked incomplete with a
// note saying what's missing. Nothing here makes anything up either: it only keeps or clears.

import type { Category } from "./types";

/** What Gemini returns for one recipe: every value copied as written, "" when the source doesn't say. */
export type RawRecipe = {
  title: string;
  servings_text: string;
  time_text: string;
  cuisine_text: string;
  ingredients: { amount_text: string; name: string; aisle: string }[];
  steps: string[];
};

/** An ingredient on a draft. `missing` marks one whose amount wasn't in the source. */
export type DraftIngredient = {
  name: string;
  qty: number | null;
  unit: string;
  /** The amount as written when it isn't a plain number, e.g. "to taste" or "2 to 3". */
  amountText: string;
  category: Category;
  missing?: boolean;
  /** Caught by only one of the two readings of a video, so the person should check it. */
  unsure?: boolean;
};

export type CheckedRecipe = {
  title: string | null;
  servings: number | null;
  minutes: number | null;
  cuisine: string | null;
  ingredients: DraftIngredient[];
  steps: string[];
  incomplete: boolean;
  missingNote: string | null;
};

export type DraftFields = {
  title: string | null;
  servings: number | null;
  minutes: number | null;
  ingredients: DraftIngredient[];
  steps: string[];
};

const AISLES: Category[] = ["Produce", "Protein", "Dairy", "Bakery", "Pantry"];

const FRACTIONS: Record<string, string> = {
  "½": " 1/2", "⅓": " 1/3", "⅔": " 2/3", "¼": " 1/4", "¾": " 3/4", "⅕": " 1/5", "⅛": " 1/8", "⅜": " 3/8", "⅝": " 5/8", "⅞": " 7/8",
};

/** Lower case, fractions spelled out, dashes and spacing evened out, so "1½ Cups" matches "1 1/2 cups". */
export function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/[½⅓⅔¼¾⅕⅛⅜⅝⅞]/g, (c) => FRACTIONS[c])
    .replace(/\u2044/g, "/")
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/(\d)\s*\/\s*(\d)/g, "$1/$2")
    .replace(/(\d)\s*-\s*(\d)/g, "$1-$2")
    .replace(/\s+/g, " ")
    .trim();
}

const STOP = new Set(
  "the and for with into onto from then until about over your you this that them they its it's are was were has have had will can each all any but not off out per add".split(" "),
);

/** The meaningful words of a piece of text: 3+ letters, not "the", "and" and so on. */
function words(s: string): string[] {
  return normalize(s).match(/[a-z\u00c0-\u024f]{3,}/g)?.filter((w) => !STOP.has(w)) ?? [];
}

/** A word counts as present if the source has it, or it with or without a plural "s"/"es". */
function hasWord(source: Set<string>, w: string): boolean {
  return source.has(w) || source.has(w + "s") || source.has(w + "es") || (w.endsWith("s") && source.has(w.slice(0, -1))) || (w.endsWith("es") && source.has(w.slice(0, -2)));
}

function inSource(normSource: string, text: string): boolean {
  const t = normalize(text);
  return t.length > 0 && normSource.includes(t);
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// A new line, a bullet, or the end of a sentence. "2 lb. cucumbers" is one line: a "." after a
// short unit like lb, oz or tsp doesn't end a sentence.
const SENTENCE_BREAK = /\n|•|(?<=[!?;])\s+|(?<!\b(?:lbs?|oz|tsp|tbsp|tbs|tbl|g|gm|kg|ml|cl|dl|pt|qt|fl|pkg|approx|no|min|mins|hr|hrs|in|c|t)\.)(?<=\.)\s+/i;

/**
 * The amount must be written on the same line (or sentence) as the ingredient, as a whole: "3" in
 * "2-3 chillies" doesn't count as "3 lentils". Captions with no line breaks are split by sentence.
 */
function amountWithName(sourceText: string, amount: string, nameWords: string[]): boolean {
  const a = normalize(amount);
  if (!a) return false;
  const re = new RegExp("(^|[^\\d./-])" + escapeRe(a) + "($|[^\\d/])");
  const lines = sourceText.split(SENTENCE_BREAK).map(normalize);
  return lines.some((line) => re.test(line) && nameWords.some((w) => hasWord(new Set(words(line)), w)));
}

/** "1", "1.5", "1/2", "1 1/2" at the start of an amount. Returns the number and the rest. */
function leadingNumber(amount: string): { value: number; rest: string } | null {
  const m = amount.match(/^(\d+(?:\.\d+)?)(?:\s+(\d+)\/(\d+))?(?:\/(\d+))?\s*(.*)$/);
  if (!m) return null;
  let value = Number(m[1]);
  if (m[2] && m[3]) value += Number(m[2]) / Number(m[3]);
  if (m[4]) value = Number(m[1]) / Number(m[4]);
  if (!Number.isFinite(value) || value <= 0) return null;
  return { value: Math.round(value * 1000) / 1000, rest: m[5].trim() };
}

/** Turn a checked amount into a number and unit when it is exactly that, else keep it as written. */
export function splitAmount(amount: string): { qty: number | null; unit: string; amountText: string } {
  const a = normalize(amount);
  // Ranges ("2-3", "2 to 3") and anything not starting with a number stay as written.
  if (/^\d[\d./ ]*\s*(-|to|or)\s*\d/.test(a)) return { qty: null, unit: "", amountText: amount.trim() };
  const n = leadingNumber(a);
  if (!n) return { qty: null, unit: "", amountText: amount.trim() };
  // "1 (14 oz) can" and other amounts with extra detail stay as written.
  if (/[()\d]/.test(n.rest) || n.rest.length > 20) return { qty: null, unit: "", amountText: amount.trim() };
  return { qty: n.value, unit: n.rest.replace(/\.$/, ""), amountText: "" };
}

/** Words that make a number a serving size, not how many pancakes it makes. */
export const PEOPLE = /serv|portion|porcion|porzion|porç|person|people|feed|adult|kid|child|guest|famil/i;

export type ServingsRead = { value: number | null; range: boolean; yieldText?: string };

/**
 * Whole number of servings, only when the source gives one number of servings ("Serves 4",
 * "4 portions"). "Makes 8 pancakes" is how much it makes, not how many it serves, so it's left
 * for the person to decide.
 */
export function parseServings(text: string): ServingsRead {
  const t = normalize(text);
  if (/\b(makes?|yields?|yielding)\b/.test(t) && !/\b(serv|portion|people|person|persons)/.test(t)) {
    return { value: null, range: false, yieldText: text.trim().slice(0, 80) };
  }
  // "12 pancakes" is a yield too. A bare number, or one with a word for people or portions, is servings.
  const people = PEOPLE.test(t);
  if (!people && /\d/.test(t) && /[a-z\u00c0-\u024f]/.test(t.replace(/\b(for|about|around|approx|approximately|roughly|up to)\b/g, ""))) {
    return { value: null, range: false, yieldText: text.trim().slice(0, 80) };
  }
  if (/\d\s*(-|to|or)\s*\d/.test(t)) return { value: null, range: true };
  const m = t.match(/\d+/);
  const v = m ? Number(m[0]) : NaN;
  return { value: Number.isInteger(v) && v >= 1 && v <= 50 ? v : null, range: false };
}

/** Minutes from "1 hour 30 minutes", "1 hr 15 min", "45 mins", "1h30". Ranges give nothing. */
export function parseMinutes(text: string): number | null {
  const t = normalize(text);
  if (/\d\s*(-|to|or)\s*\d/.test(t)) return null;
  const hm = t.match(/^(\d+)\s*h\s*(\d+)$/);
  if (hm) return Number(hm[1]) * 60 + Number(hm[2]);
  let total = 0;
  let found = false;
  for (const m of t.matchAll(/(\d+(?:\.\d+)?|\d+\s+1\/2|1\/2)\s*(hours?|hrs?|h|minutes?|mins?|m)\b/g)) {
    const raw = m[1];
    const n = raw === "1/2" ? 0.5 : raw.includes(" 1/2") ? Number(raw.split(" ")[0]) + 0.5 : Number(raw);
    total += m[2].startsWith("h") ? n * 60 : n;
    found = true;
  }
  if (!found) return null;
  const v = Math.round(total);
  return v >= 1 && v <= 1440 ? v : null;
}

function list(items: string[]): string {
  if (items.length <= 2) return items.join(" and ");
  return items.slice(0, -1).join(", ") + ", and " + items[items.length - 1];
}

/**
 * What a draft is missing, worked out from its fields. Used when the check runs, and again when
 * someone saves after editing, so the note always matches the recipe as saved.
 */
export function missingFrom(d: DraftFields, extra: { servingsRange?: boolean; yieldText?: string; video?: boolean; unsureSteps?: number[] } = {}) {
  const parts: string[] = [];
  if (!d.ingredients.length) parts.push("the ingredients");
  const noAmount = d.ingredients.filter((i) => i.missing && i.qty === null).map((i) => i.name.toLowerCase());
  if (noAmount.length) {
    const named = noAmount.length > 8 ? [...noAmount.slice(0, 8), noAmount.length - 8 + " more"] : noAmount;
    parts.push((noAmount.length === 1 ? "the amount of " : "amounts for ") + list(named));
  }
  if (!d.steps.length) parts.push("the steps");
  if (d.servings === null) {
    parts.push(
      extra.yieldText ? `the number of servings (it says "${extra.yieldText}")`
      : extra.servingsRange ? "one number of servings (it gives a range)"
      : "the number of servings",
    );
  }
  if (d.minutes === null) parts.push("the total time");
  const notes = parts.length ? [(extra.video ? "Not clear from the video: " : "Not in the source: ") + parts.join("; ") + "."] : [];
  const names = d.ingredients.filter((i) => i.unsure).map((i) => i.name.toLowerCase());
  const steps = extra.unsureSteps ?? [];
  const unsure = [
    ...(names.length > 8 ? [...names.slice(0, 8), names.length - 8 + " more ingredients"] : names),
    ...(steps.length ? [(steps.length === 1 ? "step " : "steps ") + steps.join(", ")] : []),
  ];
  if (unsure.length) notes.push("Check in the video: " + unsure.join("; ") + ".");
  return { incomplete: notes.length > 0, missingNote: notes.length ? notes.join(" ").slice(0, 1000) : null };
}

/**
 * Ingredients: the name must be in the source, and the amount must be copied exactly, on the same
 * line as the name. `alsoNamedIn` is more text where a name (never an amount) may appear: a Muse
 * import's steps mention "water" that its ingredient list leaves out.
 */
export function checkIngredients(list: RawRecipe["ingredients"], sourceText: string, alsoNamedIn = ""): DraftIngredient[] {
  const sourceWords = new Set(words(sourceText + "\n" + alsoNamedIn));
  const ingredients: DraftIngredient[] = [];
  for (const ing of list) {
    const name = (ing.name ?? "").trim();
    const nameWords = words(name);
    if (!nameWords.length || !nameWords.some((w) => hasWord(sourceWords, w))) continue; // not in the source: dropped
    const category = AISLES.includes(ing.aisle as Category) ? (ing.aisle as Category) : "Pantry";
    const amount = (ing.amount_text ?? "").trim();
    if (amount && amountWithName(sourceText, amount, nameWords)) {
      const split = splitAmount(amount);
      ingredients.push({ name: name.slice(0, 80), category, ...split });
    } else {
      ingredients.push({ name: name.slice(0, 80), qty: null, unit: "", amountText: "", category, missing: true });
    }
    if (ingredients.length >= 100) break;
  }
  return ingredients;
}

/** Check one recipe Gemini returned against the source text it came from. */
export function checkRecipe(raw: RawRecipe, sourceText: string): CheckedRecipe {
  const normSource = normalize(sourceText);
  const sourceWords = new Set(words(sourceText));

  // Title: most of its words must be in the source. Otherwise Gemini named it, so leave it empty.
  const titleWords = words(raw.title ?? "");
  const titleFound = titleWords.filter((w) => hasWord(sourceWords, w)).length;
  const title = titleWords.length && titleFound / titleWords.length >= 0.75 ? raw.title.trim().slice(0, 140) : null;

  const ingredients = checkIngredients(raw.ingredients ?? [], sourceText);

  // Steps: most of each step's words must be in the source, so a step Gemini wrote itself is dropped.
  const steps: string[] = [];
  for (const s of raw.steps ?? []) {
    // "1. Heat the oil" becomes "Heat the oil": the page numbers the steps itself.
    const text = (s ?? "").trim().replace(/^(step\s*)?\d{1,2}\s*[.):-]\s+/i, "");
    const w = words(text);
    if (!w.length) continue;
    const found = w.filter((x) => hasWord(sourceWords, x)).length;
    if (found / w.length >= 0.6) steps.push(text.slice(0, 2000));
    if (steps.length >= 60) break;
  }

  // Servings and time: the text must be in the source; we read the number ourselves.
  const servingsText = (raw.servings_text ?? "").trim();
  const sv = servingsText && inSource(normSource, servingsText) ? parseServings(servingsText) : ({ value: null, range: false } as ServingsRead);
  const timeText = (raw.time_text ?? "").trim();
  const minutes = timeText && inSource(normSource, timeText) ? parseMinutes(timeText) : null;

  // Cuisine: only when the source names it.
  const cuisineText = (raw.cuisine_text ?? "").trim();
  const cuisine = cuisineText && inSource(normSource, cuisineText) ? cuisineText.slice(0, 40) : null;

  const fields = { title, servings: sv.value, minutes, ingredients, steps };
  return { ...fields, cuisine, ...missingFrom(fields, { servingsRange: sv.range, yieldText: sv.yieldText }) };
}
