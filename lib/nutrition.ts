// Works out a recipe's nutrition from its ingredients and the USDA's food data (lib/foods.json).
// Plain arithmetic, no AI. The never-guess rule holds here too: an ingredient with no amount, no
// known weight, or a name we don't recognise is left out and named, and when too much is left out
// there's no estimate at all.
import type { Ingredient } from "./types";

type Food = {
  usda: string | null;
  /** Spices, herbs, salt: leaving one out hardly changes the total. */
  small?: boolean;
  /** Calories, protein, carbs, fat, fibre, sugar (g) and sodium (mg) in 100 g. */
  per100?: (number | null)[];
  /** Grams in one millilitre. */
  gml?: number;
  /** Grams in "each" (one onion), a clove, a slice and so on. */
  pieces?: Record<string, number>;
};
export type FoodData = { foods: Food[]; names: Record<string, number> };

export const NUTRIENTS = [
  { label: "Calories", unit: "kcal", step: 10 },
  { label: "Protein", unit: "g", step: 1 },
  { label: "Carbs", unit: "g", step: 1 },
  { label: "Fat", unit: "g", step: 1 },
  { label: "Fibre", unit: "g", step: 1 },
  { label: "Sugar", unit: "g", step: 1 },
  { label: "Sodium", unit: "mg", step: 10 },
] as const;
const SODIUM = 6;

export type Counted = { name: string; usda: string; grams: number };
export type Left = { name: string; why: string };
export type Estimate = {
  /** One number per NUTRIENTS entry; null when that one can't be worked out. Null when there's no estimate. */
  values: (number | null)[] | null;
  counted: Counted[];
  left: Left[];
};

const GRAMS: Record<string, number> = { mg: 0.001, g: 1, gm: 1, gram: 1, kg: 1000, kilo: 1000, kilogram: 1000, kgs: 1000, gms: 1, oz: 28.3495, ounce: 28.3495, lb: 453.592, lbs: 453.592, pound: 453.592 };
const ML: Record<string, number> = {
  ml: 1, millilitre: 1, milliliter: 1, cl: 10, dl: 100, l: 1000, litre: 1000, liter: 1000,
  tsp: 4.92892, teaspoon: 4.92892, tbsp: 14.7868, tbs: 14.7868, tablespoon: 14.7868, cup: 236.588, "fl oz": 29.5735, "fluid ounce": 29.5735, pint: 473.176, quart: 946.353,
};
const PIECE: Record<string, string> = { "": "each", whole: "each", piece: "each", small: "each", medium: "each", large: "each", ear: "each", rib: "stalk" };

/** Words about how an ingredient is cut or sold. Taking them away doesn't change which food it is. */
const DROP = new Set(
  ("fresh freshly chopped finely roughly coarsely fine diced minced sliced thinly thickly grated crushed shredded peeled deveined seeded deseeded cored " +
    "trimmed halved quartered cubed cut julienned torn packed lightly loosely softened melted chilled cold warm large medium small ripe organic raw uncooked " +
    "boneless skinless rinsed drained cleaned washed whole beaten sifted optional and into in pieces piece cubes cube chunks chunk thick thin thick-cut pure good-quality of a the").split(" "),
);

function singular(w: string): string {
  if (/^(leaves|halves|loaves)$/.test(w)) return { leaves: "leaf", halves: "half", loaves: "loaf" }[w]!;
  if (/^chill?ies$/.test(w)) return w.slice(0, -2);
  if (/ies$/.test(w) && w.length > 4) return w.slice(0, -3) + "y";
  if (/(oes|ches|shes|sses|xes)$/.test(w)) return w.slice(0, -2);
  return /[^su]s$/.test(w) && w.length > 3 ? w.slice(0, -1) : w;
}
const tokens = (s: string) => s.toLowerCase().replace(/[\u2018\u2019]/g, "'").split(/[^\p{L}\p{N}'%/-]+/u).filter(Boolean).map(singular);
/** Word order doesn't matter: "chickpeas, canned" is "canned chickpeas". */
const keyOf = (words: string[]) => [...words].sort().join(" ");

/** After a comma, these words can make it a different food: "beans, dried", "butter, or oil". */
const CHANGES = /\b(or|cooked|canned|tinned|dried|dry|frozen|skim|low|reduced|fat|free|nonfat|light|lean|sweetened|unsweetened|smoked|roasted|candied|pickled|preserved|powdered|powder|juice|zest|skin|bone|milk|sauce|flavou?red|imitation|vegan)\b/i;

/** The name, then the name with its closing notes taken off one at a time: ", cut into strips". */
function shorter(name: string): string[] {
  const parts = name.split(",");
  const out = [name];
  while (parts.length > 1 && !CHANGES.test(parts.at(-1)!)) {
    parts.pop();
    out.push(parts.join(","));
  }
  return out;
}

/** Looks names up the way lib/foods.json lists them. Only whole names match, never part of one. */
function finder({ foods, names }: FoodData) {
  const index = new Map(Object.entries(names).map(([n, i]) => [keyOf(tokens(n)), foods[i]]));
  const drop = new Set([...DROP].map(singular));
  return (name: string): Food | null => {
    const plain = name.replace(/\([^)]*(\)|$)/g, " ").replace(/\b(for|plus|to taste|to serve|to garnish|as needed|at room temperature|divided)\b.*$/i, " ");
    for (const n of [name, ...shorter(plain)]) {
      const words = tokens(n);
      const hit = index.get(keyOf(words)) ?? index.get(keyOf(words.filter((w) => !drop.has(w))));
      if (hit) return hit;
    }
    return null;
  };
}

/** The amount as a number and a unit we know, including "1 (14 oz) can", which gives its own weight. */
function amountOf(i: Ingredient, food: Food | null): { qty: number; unit: string } | null {
  if (i.qty !== null) {
    const unit = i.unit.toLowerCase().replace(/\./g, "").replace(/\b(heaping|heaped|level|rounded|packed|generous|scant)\b/g, "").trim();
    return { qty: i.qty, unit: unit.split(/\s+/).map(singular).join(" ") };
  }
  const pack = i.amountText.toLowerCase().match(/^(\d+(?:\.\d+)?)\s*\(\s*(\d+(?:\.\d+)?)[\s-]*(g|gram|ml|oz|ounce|lb|pound)s?\.?\s*\)\s*[a-z]+$/);
  if (!pack) return null;
  // The weight on a tin of beans includes the liquid, so use the USDA's drained weight for a usual tin.
  const tin = Number(pack[2]) * (GRAMS[pack[3]] ?? 1);
  if (food?.pieces?.can && tin > 380 && tin < 460) return { qty: Number(pack[1]), unit: "can" };
  return { qty: Number(pack[1]) * Number(pack[2]), unit: pack[3] };
}

export function estimate(ingredients: Ingredient[], servings: number | null, data: FoodData): Estimate {
  const find = finder(data);
  const counted: Counted[] = [];
  const left: Left[] = [];
  const total: (number | null)[] = NUTRIENTS.map(() => 0);
  // How much of the recipe is in the total, and how much isn't. Seasonings don't count either way.
  let inGrams = 0;
  let outGrams = 0;
  let main = 0;
  let outUnknown = 0;
  let missingMain = false;

  for (const i of ingredients) {
    const food = find(i.name);
    const amount = amountOf(i, food);
    if (!food?.small) main++;
    // Oil for frying mostly stays in the pan, and part of bone-in meat is bone.
    const uneaten = /\bfrying\b/i.test(i.name) ? "most of it isn't eaten" : /\bbone[- ]in\b/i.test(i.name) ? "part of the weight is bone" : null;
    const piece = amount ? PIECE[amount.unit] ?? amount.unit : "";
    // "3 garlic cloves" has its piece in the name instead of the unit.
    const named = piece === "each" ? tokens(i.name).find((w) => w !== "each" && food?.pieces?.[w]) : undefined;
    const known = amount && (GRAMS[amount.unit] ?? (ML[amount.unit] && food?.gml ? ML[amount.unit] * food.gml : food?.pieces?.[named ?? piece]));

    if (food?.per100 && food.usda && amount && known && !uneaten) {
      const grams = amount.qty * known;
      counted.push({ name: i.name, usda: food.usda, grams });
      if (!food.small) inGrams += grams;
      food.per100.forEach((v, n) => {
        if (v === null && !food.small) total[n] = null;
        else if (total[n] !== null) total[n] += ((v ?? 0) * grams) / 100;
      });
      continue;
    }

    left.push({
      name: i.name,
      why:
        uneaten ??
        (!amount ? (/\d/.test(i.amountText) ? "the amount isn't exact" : "no amount given") : !food?.per100 ? "not in the food data" : "no known weight for this amount"),
    });
    // "Maple syrup, for serving" is an extra, not part of the dish itself.
    const extra = !amount && /\b(for (serving|garnish(ing)?|dusting|topping|drizzling)|to (serve|garnish)|optional)\b/i.test(`${i.name} ${i.amountText}`);
    if (extra && !food?.small) main--;
    if (food?.small || extra) continue;
    const rough = amount && (GRAMS[amount.unit] ?? ML[amount.unit]);
    if (rough) outGrams += amount.qty * rough;
    else {
      outUnknown++;
      // "4 samosas" we can't weigh, or meat, rice or flour with no amount, could be most of the dish.
      const starchy = !!food?.per100 && (food.per100[0] ?? 0) >= 200 && (food.per100[2] ?? 0) >= 40;
      if (i.category === "Protein" || starchy || (amount && !/^(pinch|dash|sprig|leaf|drop|handful)$/.test(amount.unit))) missingMain = true;
    }
  }

  const tooMuch = !inGrams || missingMain || outGrams > 0.2 * (inGrams + outGrams) || outUnknown > 0.2 * main;
  if (tooMuch) return { values: null, counted, left };
  // Most of a dish's sodium is its salt, so without the salt the number would mislead.
  if (left.some((l) => tokens(l.name).includes("salt"))) total[SODIUM] = null;
  return { values: total.map((v) => (v === null ? null : v / (servings || 1))), counted, left };
}
