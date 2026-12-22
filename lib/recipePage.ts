// Reads a recipe web page. Most recipe sites publish their recipe as structured data
// (schema.org Recipe, in a <script type="application/ld+json"> tag) for search engines. When it's
// there, we read the recipe from it directly, with no AI. When it isn't, we pull the page's
// readable text out so Gemini can copy the recipe from that.
//
// Either way the result goes through the same never-guess check as everything else.
import type { RawRecipe } from "./importCheck";

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", frac12: "½", frac14: "¼", frac34: "¾", deg: "°", ndash: "-", mdash: "-", hellip: "…", rsquo: "'", lsquo: "'", rdquo: '"', ldquo: '"' };

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z0-9]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

/** Text from a value that may hold HTML: tags removed, entities decoded, spacing tidied. */
function clean(v: unknown): string {
  if (typeof v !== "string") return "";
  return decodeEntities(v.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
}

// ---------------------------------------------------------------------------------------------
// One ingredient line ("1 1/2 cups plain flour, sifted") split into amount and name, without AI.
// ---------------------------------------------------------------------------------------------

const UNITS = new Set(
  ("cup cups c tbsp tbsps tbs tbl tablespoon tablespoons tsp tsps teaspoon teaspoons g gm gms gram grams kg kgs kilogram kilograms " +
    "mg ml mls millilitre millilitres milliliter milliliters l litre litres liter liters dl cl oz ounce ounces fl lb lbs pound pounds " +
    "pint pints pt quart quarts qt gallon gallons clove cloves can cans tin tins jar jars packet packets package packages pkg " +
    "pinch pinches dash dashes sprig sprigs bunch bunches handful handfuls slice slices stick sticks piece pieces stalk stalks " +
    "head heads leaf leaves sheet sheets inch inches cm knob knobs drop drops scoop scoops bag bags bottle bottles").split(" "),
);

// Longest forms first, so "1 ½" and "1 1/2" aren't read as just "1".
const NUMBER = String.raw`(?:\d+\s*[½⅓⅔¼¾⅕⅛⅜⅝⅞]|\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:[.,]\d+)?|[½⅓⅔¼¾⅕⅛⅜⅝⅞])`;
const RANGE = String.raw`${NUMBER}(?:\s*(?:-|–|to|or)\s*${NUMBER})?`;
const LEAD = new RegExp(String.raw`^(${RANGE})(\s*\([^)]{1,40}\))?\s*`, "i");
const WORDY_LEAD = /^((?:a\s+)?(?:pinch|dash|handful|splash|sprinkle|drizzle|few|couple|knob|squeeze|little)(?:\s+of)?)\s+/i;
const TRAILING = /(?:,\s*|\s+)((?:to taste|as needed|as required|for garnish(?:ing)?|to garnish|for serving|to serve|optional|\(optional\)))\s*$/i;

const UNIT_WORD = /^([a-zA-Z]+)\.?(\s+of\b)?\s*/;
const MORE = new RegExp(String.raw`^(?:minus|plus|\+|and)\s+${RANGE}\s*`, "i");

/**
 * Splits "1 1/2 cups plain flour" into amount "1 1/2 cups" and name "plain flour". The amount is
 * always an exact piece of the line as written, so the never-guess check can find it there.
 */
export function splitIngredientLine(line: string): { amount_text: string; name: string } {
  const text = line.replace(/\(\(/g, "(").replace(/\)\)/g, ")").replace(/\s+/g, " ").trim();
  const m = text.match(LEAD);
  if (m) {
    let end = m[0].length;
    const takeUnit = () => {
      const u = text.slice(end).match(UNIT_WORD);
      const after = u ? text.slice(end + u[0].length) : "";
      // "2 cloves (optional)": here "cloves" is the ingredient, not a unit.
      if (u && UNITS.has(u[1].toLowerCase()) && after && !after.startsWith("(")) end += u[0].length;
    };
    takeUnit();
    // "2 cups minus 2 tablespoons flour" keeps the whole amount together.
    const more = text.slice(end).match(MORE);
    if (more) {
      end += more[0].length;
      takeUnit();
    }
    const amount = text.slice(0, end).replace(/\s+of\s*$/i, "").trim();
    const name = text.slice(end).trim();
    return { amount_text: amount, name: name || text };
  }
  const w = text.match(WORDY_LEAD);
  if (w) return { amount_text: w[1], name: text.slice(w[0].length).trim() };
  const t = text.match(TRAILING);
  if (t) return { amount_text: t[1].replace(/[()]/g, ""), name: text.slice(0, t.index).trim() };
  return { amount_text: "", name: text };
}

/** A best guess at the grocery aisle, only so the grocery list is sorted. It never changes the recipe. */
const AISLE_WORDS: [string, RegExp][] = [
  ["Dairy", /\b(milk|cream|butter|cheese|yog(h)?urt|curd|dahi|ghee|paneer|egg|eggs|buttermilk|feta|parmesan|mozzarella)\b/i],
  ["Protein", /\b(chicken|beef|lamb|mutton|pork|turkey|fish|salmon|tuna|cod|prawn|prawns|shrimp|mince|bacon|sausage|tofu|keema)\b/i],
  ["Bakery", /\b(bread|bun|buns|roll|rolls|pita|naan|tortilla|tortillas|baguette|brioche|croissant)\b/i],
  ["Produce", /\b(onion|onions|garlic|ginger|tomato|tomatoes|potato|potatoes|carrot|carrots|lemon|lemons|lime|limes|chilli|chillies|chili|chilies|pepper|peppers|coriander|cilantro|parsley|mint|basil|spinach|lettuce|cucumber|apple|apples|banana|bananas|avocado|mushroom|mushrooms|celery|zucchini|courgette|aubergine|eggplant|cabbage|cauliflower|broccoli|peas|scallion|scallions|spring onion|shallot|shallots|herbs|berries|orange|oranges)\b/i],
];

export function aisleFor(name: string): string {
  // "black pepper", "chilli powder", "garlic powder" are pantry spices, not produce.
  if (/\b(powder|ground|dried|flakes|seeds|paste|sauce|stock|broth|oil|vinegar|black pepper|white pepper|peppercorns)\b/i.test(name)) return "Pantry";
  for (const [aisle, re] of AISLE_WORDS) if (re.test(name)) return aisle;
  return "Pantry";
}

// ---------------------------------------------------------------------------------------------
// schema.org Recipe structured data
// ---------------------------------------------------------------------------------------------

function isRecipe(node: unknown): node is Record<string, unknown> {
  if (!node || typeof node !== "object") return false;
  const t = (node as Record<string, unknown>)["@type"];
  return t === "Recipe" || (Array.isArray(t) && t.includes("Recipe"));
}

/** Every Recipe in the page's structured data, wherever it's nested (@graph, arrays, mainEntity). */
function findRecipeNodes(html: string): Record<string, unknown>[] {
  const found: Record<string, unknown>[] = [];
  const walk = (v: unknown, depth: number) => {
    if (depth > 6 || found.length >= 5 || !v || typeof v !== "object") return;
    if (Array.isArray(v)) return v.forEach((x) => walk(x, depth + 1));
    if (isRecipe(v)) {
      found.push(v);
      return;
    }
    const o = v as Record<string, unknown>;
    for (const k of ["@graph", "mainEntity", "mainEntityOfPage", "itemListElement", "item"]) walk(o[k], depth + 1);
  };
  for (const m of html.matchAll(/<script[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      walk(JSON.parse(m[1].trim()), 0);
    } catch {
      // Some sites publish broken JSON. Skip it; the page text is the fallback.
    }
  }
  return found;
}

/** "PT1H30M" → "1 hour 30 minutes". Only a total time; prep and cook times aren't added up. */
function isoDuration(v: unknown): string {
  if (typeof v !== "string") return "";
  const m = v.match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?/i);
  if (!m || (!m[1] && !m[2] && !m[3])) return "";
  const days = Number(m[1] ?? 0), hours = Number(m[2] ?? 0) + days * 24, mins = Number(m[3] ?? 0);
  if (!hours && !mins) return "";
  return [hours ? hours + (hours === 1 ? " hour" : " hours") : "", mins ? mins + (mins === 1 ? " minute" : " minutes") : ""].filter(Boolean).join(" ");
}

function texts(v: unknown): string[] {
  if (typeof v === "string") return [clean(v)].filter(Boolean);
  if (typeof v === "number" && Number.isFinite(v)) return [String(v)];
  if (Array.isArray(v)) return v.flatMap(texts);
  return [];
}

/** Steps from strings, HowToStep or HowToSection (whose steps are in itemListElement). */
function steps(v: unknown, depth = 0): string[] {
  if (depth > 4 || !v) return [];
  if (typeof v === "string") {
    // One string may hold several steps, as paragraphs, list items or lines.
    return v.split(/<\/(?:p|li)>|<br\s*\/?>|\n/i).map(clean).filter(Boolean);
  }
  if (Array.isArray(v)) return v.flatMap((x) => steps(x, depth + 1));
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    if (o.itemListElement) return steps(o.itemListElement, depth + 1);
    return texts(o.text ?? o.name);
  }
  return [];
}

/**
 * Recipes from the page's structured data, in the same shape Gemini returns, plus the text they
 * were read from, so the never-guess check can run on them just the same.
 */
export function recipesFromStructuredData(html: string): { recipes: RawRecipe[]; sourceText: string } | null {
  const nodes = findRecipeNodes(html);
  if (!nodes.length) return null;
  const lines: string[] = [];
  const recipes: RawRecipe[] = [];
  for (const n of nodes) {
    const title = clean(n.name);
    const yields = texts(n.recipeYield);
    // Sites often give "4" and "4 servings" both; a plain number means servings.
    const servings = yields.find((y) => /serv|portion|people|person/i.test(y)) ?? yields.find((y) => /^\d+$/.test(y)) ?? yields[0] ?? "";
    const servingsText = /^\d+$/.test(servings) ? "Serves " + servings : servings;
    const time = isoDuration(n.totalTime);
    const cuisine = texts(n.recipeCuisine)[0] ?? "";
    const ingLines = texts(n.recipeIngredient ?? n.ingredients);
    const stepLines = steps(n.recipeInstructions);
    if (!ingLines.length && !stepLines.length) continue;

    lines.push(title, servingsText, time ? "Total time: " + time : "", cuisine, ...ingLines, ...stepLines, "");
    recipes.push({
      title,
      servings_text: servingsText,
      time_text: time,
      cuisine_text: cuisine,
      ingredients: ingLines.map((l) => {
        const s = splitIngredientLine(l);
        return { ...s, aisle: aisleFor(s.name) };
      }),
      steps: stepLines,
    });
  }
  return recipes.length ? { recipes, sourceText: lines.filter((l, i) => l || lines[i - 1]).join("\n") } : null;
}

/** The page's readable text, for Gemini: scripts, menus, headers and footers left out. */
export function readableText(html: string): string {
  let h = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<head\b[\s\S]*?<\/head>/i, " ")
    .replace(/<(script|style|noscript|svg|template|iframe|nav|header|footer|form|aside)\b[\s\S]*?<\/\1>/gi, " ");
  const main = h.match(/<(article|main)\b[\s\S]*?<\/\1>/i);
  if (main && main[0].length > 1500) h = main[0];
  const text = decodeEntities(
    h
      .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr|\/section|\/article)\b[^>]*>/gi, "\n")
      .replace(/<li\b[^>]*>/gi, "\n• ")
      .replace(/<[^>]+>/g, " "),
  );
  return text
    .split("\n")
    .map((l) => l.replace(/[ \t\u00a0]+/g, " ").trim())
    .filter(Boolean)
    .join("\n")
    .slice(0, 20_000);
}

/** The page's title, for the source label when nothing better is known. */
export function pageTitle(html: string): string {
  return clean(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "").slice(0, 140);
}
