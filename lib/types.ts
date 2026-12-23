import type { StaticImageData } from "next/image";

/** Grocery aisle an ingredient belongs to. The grocery list shows them in this order. */
export type Category = "Produce" | "Protein" | "Dairy" | "Bakery" | "Pantry";

export type Ingredient = {
  name: string;
  /** null when the source didn't give an amount. Never guessed. */
  qty: number | null;
  /** Empty string when the amount is a count, e.g. "1 yellow onion". */
  unit: string;
  /** The amount as the source wrote it when it isn't a plain number, e.g. "to taste" or "2 to 3". */
  amountText: string;
  category: Category;
  /** The source gave no amount for this one, and nobody has filled it in since. */
  missing?: boolean;
};

export type SlotKey = "breakfast" | "main" | "salad";

export type Recipe = {
  id: string;
  familyId: string;
  createdBy: string | null;
  title: string;
  collection: string;
  cuisine: string;
  minutes: number | null;
  servings: number | null;
  mealType: SlotKey | null;
  healthy: boolean;
  /** A sample picture that ships with the site, or a temporary link to a family member's photo. */
  img: StaticImageData | string | null;
  alt: string;
  /** The logged dish whose photo is the cover, if it isn't the recipe's own picture. */
  coverDish: string | null;
  /** Who took the cover photo; null when it's the recipe's own picture. */
  coverBy: { id: string | null; name: string } | null;
  /** The recipe came with its own picture (sample recipes only). */
  hasOwnPicture: boolean;
  description: string;
  source: string;
  sourceUrl: string | null;
  ingredients: Ingredient[];
  steps: string[];
  /** Incomplete recipes show ingredient names on the grocery list without amounts. */
  incomplete: boolean;
  /** What the source left out, shown on incomplete recipes. */
  missingNote: string | null;
};

export type PlannedMeal = { recipe: string; servings: number };

/** One day's meals. A slot is missing when nothing is planned for it. */
export type DayPlan = Partial<Record<SlotKey, PlannedMeal>>;

/** The whole planner, keyed by ISO date: plan["2026-12-07"]. */
export type Plan = Record<string, DayPlan>;

/** Grocery ticks for one week (keyed by the Monday's ISO date), then by item key. */
export type Mark = { done: boolean; atHome: boolean; at: string };
export type Marks = Record<string, Record<string, Mark>>;

export type Family = { id: string; name: string; role: "owner" | "member"; isSample: boolean };

export type Me = { id: string; name: string; isGuest: boolean };

export type RecipeComment = {
  id: string;
  authorId: string;
  author: string;
  body: string;
  /** When it was posted, as an ISO time. */
  at: string;
  edited: boolean;
};

/** One "I made this": someone cooked a recipe on a day, with or without a photo. */
export type Dish = {
  id: string;
  recipeId: string | null;
  /** null for the sample family's Emily and Grandma Ruth. */
  cookId: string | null;
  cook: string;
  title: string;
  /** The day it was cooked, as an ISO date. */
  on: string;
  photo: StaticImageData | string | null;
  /** The photo is the recipe's own sample picture, so it can't be chosen as a different cover. */
  samplePhoto: boolean;
  photoPath: string | null;
};
