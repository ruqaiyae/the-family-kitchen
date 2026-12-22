// Builds a week's grocery list from the meal planner, and the past lists for the history.
import { SLOTS } from "./data";
import { addDays, DOW_NAMES, isoOf, mondayOf, MONTH_NAMES, parseIso, weekLabel } from "./dates";
import type { Category, Marks, Plan, Recipe } from "./types";

export const CATEGORY_ORDER: Category[] = ["Produce", "Protein", "Dairy", "Bakery", "Pantry"];

type Lookup = (id: string) => Recipe | undefined;

export type GroceryItem = {
  /** "name|unit", or "name|noqty" for ingredients without an amount. */
  key: string;
  name: string;
  unit: string;
  category: Category;
  /** null when the amount isn't listed (incomplete recipe, or the source gave none). */
  qty: number | null;
  /** Titles of the recipes this item is for. */
  from: string[];
};

/** "1 1/2" for 1.5, "1/4" for 0.25: the nearest common kitchen fraction within `tolerance`, or null. */
export function asFraction(q: number, tolerance: number): string | null {
  const whole = Math.floor(q);
  const part = q - whole;
  for (const d of [2, 3, 4, 8]) {
    const n = Math.round(part * d);
    if (n > 0 && n < d && Math.abs(part - n / d) <= tolerance) {
      const g = n % 2 === 0 && d % 2 === 0 ? 2 : 1;
      const frac = n / g + "/" + d / g;
      return whole ? whole + " " + frac : frac;
    }
  }
  return null;
}

/** Whole numbers as they are, common fractions as fractions ("1/4"), anything else to one decimal place. */
export function fmtQty(q: number): string {
  if (q === Math.round(q)) return String(Math.round(q));
  return asFraction(q, 0.02) ?? String(Math.round(q * 10) / 10);
}

/**
 * Every ingredient for the 7 days starting at weekStart, scaled to the servings set on the planner.
 * The same ingredient in the same unit from two recipes becomes one line.
 */
export function groceryData(plan: Plan, weekStart: Date, lookup: Lookup): Partial<Record<Category, GroceryItem[]>> {
  const map: Record<string, GroceryItem> = {};
  for (let offset = 0; offset < 7; offset++) {
    const dayPlan = plan[isoOf(addDays(weekStart, offset))];
    if (!dayPlan) continue;
    for (const s of SLOTS) {
      const entry = dayPlan[s.key];
      if (!entry) continue;
      const r = lookup(entry.recipe);
      if (!r) continue;
      const scale = r.servings ? entry.servings / r.servings : 1;
      for (const i of r.ingredients) {
        if (r.incomplete || i.qty === null) {
          // No amount: the ingredient name goes on the list without a quantity.
          const nkey = i.name + "|noqty";
          if (!map[nkey]) map[nkey] = { key: nkey, name: i.name, unit: "", category: i.category, qty: null, from: [] };
          if (!map[nkey].from.includes(r.title)) map[nkey].from.push(r.title);
        } else {
          const key = i.name + "|" + i.unit;
          if (!map[key]) map[key] = { key, name: i.name, unit: i.unit, category: i.category, qty: 0, from: [] };
          map[key].qty = (map[key].qty ?? 0) + i.qty * scale;
          if (!map[key].from.includes(r.title)) map[key].from.push(r.title);
        }
      }
    }
  }
  const cats: Partial<Record<Category, GroceryItem[]>> = {};
  for (const it of Object.values(map)) {
    (cats[it.category] ??= []).push(it);
  }
  for (const c of CATEGORY_ORDER) cats[c]?.sort((a, b) => a.name.localeCompare(b.name));
  return cats;
}

export function plannedMealCount(plan: Plan, weekStart: Date): number {
  let n = 0;
  for (let offset = 0; offset < 7; offset++) {
    const dayPlan = plan[isoOf(addDays(weekStart, offset))];
    if (!dayPlan) continue;
    for (const s of SLOTS) if (dayPlan[s.key]) n++;
  }
  return n;
}

function itemLine(it: GroceryItem): string {
  return it.qty === null ? it.name : it.name + ": " + fmtQty(it.qty) + (it.unit ? " " + it.unit : "");
}

/** Plain-text list for the Copy button. Items marked "already have at home" are left off. */
export function groceryText(plan: Plan, weekStart: Date, lookup: Lookup, isHome: (key: string) => boolean): string {
  const cats = groceryData(plan, weekStart, lookup);
  const lines = ["The Family Kitchen grocery list (" + weekLabel(weekStart) + ")", ""];
  for (const cat of CATEGORY_ORDER) {
    const items = (cats[cat] ?? []).filter((it) => !isHome(it.key));
    if (!items.length) continue;
    lines.push(cat.toUpperCase());
    for (const it of items) {
      lines.push(
        it.qty === null
          ? "• " + it.name + " (quantity not listed, incomplete recipe), for " + it.from.join(", ")
          : "• " + itemLine(it) + ", for " + it.from.join(", "),
      );
    }
    lines.push("");
  }
  return lines.join("\n");
}

export type PastList = { week: string; finished: string; meals: string; bought: string[] };

/** Earlier weeks with planned meals, most recent first: what was planned and what was ticked off. */
export function pastLists(plan: Plan, marks: Marks, today: Date, lookup: Lookup, max = 4): PastList[] {
  const thisMonday = mondayOf(today);
  const mondays = new Set<string>();
  for (const iso of Object.keys(plan)) {
    const m = mondayOf(parseIso(iso));
    if (m < thisMonday) mondays.add(isoOf(m));
  }
  return Array.from(mondays)
    .sort()
    .reverse()
    .slice(0, max)
    .map((wk) => {
      const start = parseIso(wk);
      const titles: string[] = [];
      for (let o = 0; o < 7; o++) {
        const day = plan[isoOf(addDays(start, o))];
        for (const s of SLOTS) {
          const t = day?.[s.key] && lookup(day[s.key]!.recipe)?.title;
          if (t && !titles.includes(t)) titles.push(t);
        }
      }
      const items = Object.values(groceryData(plan, start, lookup)).flat();
      const weekMarks = marks[wk] ?? {};
      const bought = items.filter((it) => weekMarks[it.key]?.done && !weekMarks[it.key]?.atHome);
      const needed = items.filter((it) => !weekMarks[it.key]?.atHome);
      let finished = bought.length + " of " + needed.length + " items ticked off";
      if (needed.length && bought.length === needed.length) {
        const last = new Date(Math.max(...bought.map((it) => Date.parse(weekMarks[it.key].at))));
        finished = "List finished " + DOW_NAMES[last.getDay()] + ", " + MONTH_NAMES[last.getMonth()] + " " + last.getDate();
      }
      return { week: "Week of " + weekLabel(start), finished, meals: titles.join(" · "), bought: bought.map(itemLine) };
    });
}
