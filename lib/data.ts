// Meal slots, and which recipes fit which slot.
import type { Recipe, SlotKey } from "./types";

export const ALL_COLLECTIONS = "All collections";

export const SLOTS: { key: SlotKey; label: string }[] = [
  { key: "breakfast", label: "Breakfast" },
  { key: "main", label: "Main" },
  { key: "salad", label: "Salad" },
];

export const SLOT_LABEL: Record<SlotKey, string> = {
  breakfast: "Breakfast",
  main: "Main",
  salad: "Salad",
};

/** Which recipes fit which slot. Breakfast and salad recipes have their own slots; any recipe can be a main. */
export function slotRecipes(recipes: Recipe[], slot: SlotKey): Recipe[] {
  if (slot === "main") return recipes.slice();
  return recipes.filter((r) => r.mealType === slot);
}

/** The slot a recipe goes into when added from its card. */
export function defaultSlotFor(r: Recipe): SlotKey {
  return r.mealType ?? "main";
}

/** Collections in the order their first recipe was added. */
export function collectionsOf(recipes: Recipe[]): string[] {
  const out: string[] = [];
  for (const r of recipes) if (r.collection && !out.includes(r.collection)) out.push(r.collection);
  return out;
}
