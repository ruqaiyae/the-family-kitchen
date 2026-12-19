import type { StaticImageData } from "next/image";

/** Grocery aisle an ingredient belongs to. The grocery list shows them in this order. */
export type Category = "Produce" | "Protein" | "Dairy" | "Bakery" | "Pantry";

export type Ingredient = {
  name: string;
  qty: number;
  /** Empty string when the amount is a count, e.g. "1 yellow onion". */
  unit: string;
  category: Category;
};

export type Recipe = {
  id: string;
  title: string;
  collection: string;
  cuisine: string;
  minutes: number;
  servings: number;
  healthy: boolean;
  img: StaticImageData | null;
  alt: string;
  description: string;
  source: string;
  ingredients: Ingredient[];
  steps: string[];
  /** Incomplete recipes show ingredient names on the grocery list without amounts. */
  incomplete?: boolean;
  incompleteNote?: { heading: string; detail: string };
};

export type SlotKey = "breakfast" | "main" | "salad";

export type PlannedMeal = { recipe: string; servings: number };

/** One day's meals. A slot is missing when nothing is planned for it. */
export type DayPlan = Partial<Record<SlotKey, PlannedMeal>>;

/** The whole calendar, keyed by ISO date: plan["2026-12-07"]. */
export type Plan = Record<string, DayPlan>;

export type HistoryWeek = {
  week: string;
  finished: string;
  meals: string;
  bought: string[];
};
