// YouTube links. A video has no text to check a recipe against, so it's read twice, separately, and
// plain code compares the two readings: where they disagree on an amount it's left empty, and what
// only one of them caught is kept but marked for the person to check.
import { checkRecipe, missingFrom, normalize, PEOPLE, type CheckedRecipe, type DraftIngredient, type RawRecipe } from "./importCheck";

export const MAX_VIDEO_MINUTES = 20;

export function isYouTube(host: string): boolean {
  return /(^|\.)(youtube\.com|youtube-nocookie\.com|youtu\.be)$/i.test(host);
}

/** The video's id from any kind of YouTube link: watch, youtu.be, Shorts, live or embed. */
export function videoId(url: URL): string | null {
  const parts = url.pathname.split("/").filter(Boolean);
  const id =
    /(^|\.)youtu\.be$/i.test(url.hostname) ? parts[0]
    : ["shorts", "live", "embed", "v"].includes(parts[0]) ? parts[1]
    : url.searchParams.get("v");
  return id && /^[\w-]{11}$/.test(id) ? id : null;
}

// ---------- Spoken numbers ----------

const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen",
  "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const UNIT = "(?:cups?|tablespoons?|teaspoons?|tbsps?|tsps?|pounds?|lbs?|ounces?|oz|grams?|kilos?|kilograms?|litres?|liters?|pints?|quarts?|sticks?|pinch|cloves?|cans?|tins?|bunch|handful|hours?|minutes?|inch)";

/** "one and a half cups" becomes "1 1/2 cups": the same amount, written so it can be compared and scaled. */
export function spokenNumbers(text: string): string {
  return text
    .replace(new RegExp(`\\b(${TENS.join("|")})(?:[ -](${ONES.slice(1, 10).join("|")}))?\\b`, "gi"), (_, t: string, o?: string) =>
      String((TENS.indexOf(t.toLowerCase()) + 2) * 10 + (o ? ONES.indexOf(o.toLowerCase()) : 0)))
    .replace(/\bone[ -](half|third|quarter|fourth|eighth)\b/gi, "a $1")
    .replace(new RegExp(`\\b(${ONES.join("|")})\\b`, "gi"), (w) => String(ONES.indexOf(w.toLowerCase())))
    .replace(/\b3[ -](?:quarters?|fourths?)\b(?: of an?\b)?/gi, "3/4")
    .replace(/\b2[ -]thirds?\b(?: of an?\b)?/gi, "2/3")
    .replace(/\b(\d+) and (?:a )?half\b(?: of)?/gi, "$1 1/2")
    .replace(/\b(\d+) and a (?:quarter|fourth)\b/gi, "$1 1/4")
    .replace(/\b(\d+) and a third\b/gi, "$1 1/3")
    .replace(/\b(\d+) and (\d\/\d)\b/g, "$1 $2")
    .replace(new RegExp(`\\ban? (${UNIT}) and a half\\b`, "gi"), "1 1/2 $1")
    .replace(/\bhalf an?\b/gi, "1/2")
    .replace(new RegExp(`\\b(?:an? )?half (?=${UNIT}\\b)`, "gi"), "1/2 ")
    .replace(new RegExp(`\\b(?:an? )?(?:quarter|fourth)(?: of an?)? (?=${UNIT}\\b)`, "gi"), "1/4 ")
    .replace(new RegExp(`\\b(?:an? )?third(?: of an?)? (?=${UNIT}\\b)`, "gi"), "1/3 ")
    .replace(new RegExp(`\\b(?:an? )?eighth(?: of an?)? (?=${UNIT}\\b)`, "gi"), "1/8 ")
    .replace(new RegExp(`\\ban? (?=${UNIT}\\b)`, "gi"), "1 ");
}

// ---------- Comparing two readings ----------

/** One reading of the video: the recipes, and the words Gemini heard and saw. */
export type Reading = { recipes: RawRecipe[]; sourceText: string };

const UNITS: Record<string, string> = {
  tablespoon: "tbsp", tablespoons: "tbsp", tbsps: "tbsp", tbs: "tbsp", teaspoon: "tsp", teaspoons: "tsp", tsps: "tsp", cups: "cup",
  pound: "lb", pounds: "lb", lbs: "lb", ounce: "oz", ounces: "oz", gram: "g", grams: "g", gm: "g", kilogram: "kg", kilograms: "kg",
  kilo: "kg", kilos: "kg", milliliter: "ml", milliliters: "ml", millilitres: "ml", liter: "l", liters: "l", litre: "l", litres: "l",
  cloves: "clove", sticks: "stick", cans: "can", tins: "can", tin: "can", piece: "", pieces: "", whole: "", large: "", medium: "", small: "",
};
const stem = (w: string) => (w.length > 4 && w.endsWith("oes") ? w.slice(0, -2) : w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w);
const nameWords = (s: string) => new Set((normalize(s).match(/[a-z\u00c0-\u024f]{3,}/g) ?? []).filter((w) => !["and", "the", "for", "with"].includes(w)).map(stem));

/** The same ingredient if one name's words are all in the other's: "flour" and "all-purpose flour". */
function sameName(a: string, b: string): boolean {
  const [x, y] = [nameWords(a), nameWords(b)].sort((p, q) => p.size - q.size);
  return x.size > 0 && [...x].every((w) => y.has(w));
}

const hasAmount = (i: DraftIngredient) => i.qty !== null || !!i.amountText;
function amountKey(i: DraftIngredient): string {
  if (i.qty === null) return normalize(i.amountText);
  const u = normalize(i.unit).replace(/\.$/, "").replace(/ of$/, "");
  return i.qty + " " + (UNITS[u] ?? u);
}

const numbers = (s: string) => normalize(spokenNumbers(s)).match(/\d+(?:[./]\d+)?/g) ?? [];

/** Is this step in the other reading too: its numbers all of them, and at least some of its words? */
function stepAgrees(step: string, otherText: string): boolean {
  const theirs = new Set(numbers(otherText));
  if (numbers(step).some((n) => !theirs.has(n))) return false;
  const mine = [...nameWords(step)];
  const heard = nameWords(otherText);
  return mine.filter((w) => heard.has(w)).length >= mine.length * 0.4;
}

/** `text` is everything this reading says about the recipe, for checking the other one's steps. */
type Checked = { recipe: CheckedRecipe; text: string };

function check(r: Reading): Checked[] {
  // Numbers are compared as digits; the words as they were said are kept for checking the steps.
  const text = r.sourceText + "\n" + spokenNumbers(r.sourceText);
  return r.recipes
    .map((raw) => {
      const all = [text, ...(raw.steps ?? [])].join("\n");
      const recipe = checkRecipe(
        {
          ...raw,
          // A bare "12" could be 12 pancakes, so a video has to say who or how many it serves.
          servings_text: PEOPLE.test(raw.servings_text ?? "") ? spokenNumbers(raw.servings_text) : "",
          time_text: spokenNumbers(raw.time_text ?? ""),
          ingredients: (raw.ingredients ?? []).map((i) => ({ ...i, amount_text: spokenNumbers(i.amount_text ?? "") })),
        },
        text,
      );
      // The notes are short, so they can't vouch for every step. No step is dropped here: compare()
      // marks the ones the other reading doesn't back up.
      const { steps } = checkRecipe({ ...raw, ingredients: [] }, all);
      return { text: all, recipe: { ...recipe, steps } };
    })
    .filter((c) => c.recipe.ingredients.length || c.recipe.steps.length);
}

function compare(a: Checked, b: Checked | null): CheckedRecipe {
  const left = [...(b?.recipe.ingredients ?? [])];
  const take = (match: (o: DraftIngredient) => boolean) => {
    const at = left.findIndex(match);
    return at < 0 ? null : left.splice(at, 1)[0];
  };
  // Exact pairs first, so oil for the batter isn't compared with oil for the pan.
  const mine = a.recipe.ingredients.map((i) => ({ i, o: take((o) => sameName(i.name, o.name) && amountKey(i) === amountKey(o)) }));
  const ingredients: DraftIngredient[] = mine.map(({ i, o: exact }) => {
    const o = exact ?? take((x) => sameName(i.name, x.name));
    if (!o) return { ...i, unsure: true };
    if (amountKey(i) === amountKey(o)) return i;
    if (!hasAmount(o)) return { ...i, unsure: true };
    if (!hasAmount(i)) return { ...o, name: i.name, unsure: true };
    return { name: i.name, category: i.category, qty: null, unit: "", amountText: "", missing: true };
  });
  for (const o of left) if (ingredients.length < 100) ingredients.push({ ...o, unsure: true });

  // Servings, time and cuisine only when both readings say the same.
  const both = <T,>(x: T | null, y: T | null | undefined) => (x !== null && x === y ? x : null);
  const steps = a.recipe.steps;
  const fields = {
    title: a.recipe.title ?? b?.recipe.title ?? null,
    servings: both(a.recipe.servings, b?.recipe.servings),
    minutes: both(a.recipe.minutes, b?.recipe.minutes),
    ingredients,
    steps,
  };
  const unsureSteps = steps.flatMap((s, i) => (b && stepAgrees(s, b.text) ? [] : [i + 1]));
  return { ...fields, cuisine: both(a.recipe.cuisine, b?.recipe.cuisine), ...missingFrom(fields, { video: true, unsureSteps }) };
}

/** The recipes both readings support. A recipe only one of them found is kept, with everything marked. */
export function compareReadings(one: Reading, two: Reading): CheckedRecipe[] {
  let [a, b] = [check(one), check(two)];
  const size = (c: Checked[]) => c.reduce((n, x) => n + x.recipe.ingredients.length + x.recipe.steps.length, 0);
  if (size(b) > size(a)) [a, b] = [b, a]; // start from the fuller reading
  const rest = [...b];
  const pairs = a.map((x) => {
    const shared = (y: Checked) => x.recipe.ingredients.filter((i) => y.recipe.ingredients.some((o) => sameName(i.name, o.name))).length;
    const best = rest.reduce<Checked | null>((m, y) => (shared(y) > (m ? shared(m) : 0) ? y : m), null) ?? (a.length === 1 && b.length === 1 ? rest[0] : null);
    if (best) rest.splice(rest.indexOf(best), 1);
    return compare(x, best);
  });
  return [...pairs, ...rest.map((y) => compare(y, null))].slice(0, 5);
}
