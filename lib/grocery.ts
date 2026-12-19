// Builds the week's grocery list from the meal calendar.
import { recipeById, SLOTS } from "./data";
import { addDays, isoOf, weekLabel } from "./dates";
import type { Category, Plan } from "./types";

export const CATEGORY_ORDER: Category[] = ["Produce", "Protein", "Dairy", "Bakery", "Pantry"];

export type GroceryItem = {
  /** "name|unit", or "name|noqty" for ingredients from incomplete recipes. */
  key: string;
  name: string;
  unit: string;
  category: Category;
  /** null when the amount is not listed because the recipe is incomplete. */
  qty: number | null;
  /** Titles of the recipes this item is for. */
  from: string[];
};

/** Shows whole numbers as they are and everything else to one decimal place. */
export function fmtQty(q: number): string {
  if (q === Math.round(q)) return String(Math.round(q));
  return String(Math.round(q * 10) / 10);
}

/**
 * Every ingredient for the 7 days starting at weekStart, scaled to the servings set on the calendar.
 * The same ingredient in the same unit from two recipes becomes one line.
 */
export function groceryData(plan: Plan, weekStart: Date): Partial<Record<Category, GroceryItem[]>> {
  const map: Record<string, GroceryItem> = {};
  for (let offset = 0; offset < 7; offset++) {
    const dayPlan = plan[isoOf(addDays(weekStart, offset))];
    if (!dayPlan) continue;
    for (const s of SLOTS) {
      const entry = dayPlan[s.key];
      if (!entry) continue;
      const r = recipeById(entry.recipe);
      if (!r) continue;
      const scale = entry.servings / r.servings;
      for (const i of r.ingredients) {
        if (r.incomplete) {
          // Incomplete recipes: the ingredient name goes on the list, with no quantity.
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

/** Plain-text list for the Copy button. Items marked "already have at home" are left off. */
export function groceryText(plan: Plan, weekStart: Date, homeItems: Record<string, boolean>): string {
  const cats = groceryData(plan, weekStart);
  const lines = ["The Family Kitchen grocery list (" + weekLabel(weekStart) + ")", ""];
  for (const cat of CATEGORY_ORDER) {
    const items = (cats[cat] ?? []).filter((it) => !homeItems[it.key]);
    if (!items.length) continue;
    lines.push(cat.toUpperCase());
    for (const it of items) {
      lines.push(
        it.qty === null
          ? "• " + it.name + " (quantity not listed, incomplete recipe), for " + it.from.join(", ")
          : "• " + it.name + ": " + fmtQty(it.qty) + (it.unit ? " " + it.unit : "") + ", for " + it.from.join(", "),
      );
    }
    lines.push("");
  }
  return lines.join("\n");
}
