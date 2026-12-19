// Collections, meal slots, the starting calendar and past weeks, copied from the original site.
import { RECIPES } from "./recipes";
import type { HistoryWeek, Plan, Recipe, SlotKey } from "./types";

export const ALL_COLLECTIONS = "All collections";

export const COLLECTIONS = [
  ALL_COLLECTIONS,
  "Murgh Magic",
  "Mutton Mania",
  "Veggie Vibes",
  "Rice and Shine",
  "Chaat and Chutney",
  "Something Sweet",
  "Crunchy and Fresh",
  "Small Plates",
  "Beef and Beyond",
  "The Breakfast Table",
  "Fish Fryday",
];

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

export function recipeById(id: string): Recipe | undefined {
  return RECIPES.find((r) => r.id === id);
}

/** Which recipes fit which slot. Breakfast and salad are their own collections; any recipe can be a main. */
export function slotRecipes(slot: SlotKey): Recipe[] {
  if (slot === "breakfast") return RECIPES.filter((r) => r.collection === "The Breakfast Table");
  if (slot === "salad") return RECIPES.filter((r) => r.collection === "Crunchy and Fresh");
  return RECIPES.slice();
}

/** The slot a recipe goes into when added from its card. */
export function defaultSlotFor(r: Recipe): SlotKey {
  if (r.collection === "The Breakfast Table") return "breakfast";
  if (r.collection === "Crunchy and Fresh") return "salad";
  return "main";
}

export const DEFAULT_PLAN: Plan = {
  "2026-12-07": { main: { recipe: "butter-chicken", servings: 4 }, salad: { recipe: "cucumber-raita", servings: 4 } },
  "2026-12-08": { main: { recipe: "spaghetti-pomodoro", servings: 4 }, salad: { recipe: "greek-salad", servings: 4 } },
  "2026-12-09": { main: { recipe: "kebab-platter", servings: 4 }, salad: { recipe: "cucumber-raita", servings: 4 } },
  "2026-12-10": { main: { recipe: "dal-tadka", servings: 4 } },
  "2026-12-11": { main: { recipe: "fish-tacos", servings: 4 }, salad: { recipe: "cucumber-raita", servings: 4 } },
  "2026-12-12": { breakfast: { recipe: "masala-dosa", servings: 4 }, main: { recipe: "chicken-biryani", servings: 6 } },
  "2026-12-13": { breakfast: { recipe: "poha", servings: 3 } },
  "2026-12-14": { main: { recipe: "shawarma-bowl", servings: 4 }, salad: { recipe: "cucumber-raita", servings: 4 } },
  "2026-12-15": { main: { recipe: "lauki-curry", servings: 4 } },
  "2026-12-16": { main: { recipe: "rogan-josh", servings: 6 } },
  "2026-12-17": { main: { recipe: "smash-burgers", servings: 4 } },
  "2026-12-18": { main: { recipe: "med-bass", servings: 4 }, salad: { recipe: "cucumber-raita", servings: 4 } },
  "2026-12-19": { breakfast: { recipe: "masala-dosa", servings: 4 }, main: { recipe: "pav-bhaji", servings: 5 } },
  "2026-12-20": { breakfast: { recipe: "poha", servings: 3 }, main: { recipe: "mutton-kofta", servings: 4 } },
  "2026-12-21": { main: { recipe: "bbq-chicken", servings: 4 }, salad: { recipe: "cobb-salad", servings: 4 } },
  "2026-12-22": { main: { recipe: "ratatouille", servings: 4 } },
  "2026-12-24": { main: { recipe: "chicken-biryani", servings: 6 }, salad: { recipe: "cucumber-raita", servings: 6 } },
  "2026-12-25": { main: { recipe: "tandoori-tikka", servings: 4 } },
  "2026-12-26": { breakfast: { recipe: "buttermilk-pancakes", servings: 4 }, main: { recipe: "cottage-pie", servings: 6 } },
  "2026-12-27": { main: { recipe: "chicken-paella", servings: 4 }, salad: { recipe: "greek-salad", servings: 4 } },
  "2026-12-31": { main: { recipe: "butter-chicken", servings: 4 }, salad: { recipe: "cucumber-raita", servings: 4 } },
};

/** Earlier weeks, kept on record. */
export const HISTORY: HistoryWeek[] = [
  {
    week: "Week of Mon Nov 16 – Sun Nov 22, 2026",
    finished: "List finished Saturday, November 21",
    meals: "Everyday Butter Chicken · Yellow Dal Tadka · Grilled Tilapia Fish Tacos · Cucumber Raita",
    bought: ["Chicken thigh: 700 g", "Tilapia fillets: 500 g", "Plain yogurt: 870 g", "Toor dal: 250 g", "Cucumber: 2", "Corn tortillas: 8"],
  },
  {
    week: "Week of Mon Nov 23 – Sun Nov 29, 2026",
    finished: "List finished Friday, November 27",
    meals: "Sunday Chicken Biryani · Chicken Seekh Kebabs · Kanda Poha · Cucumber Raita",
    bought: ["Chicken thigh: 800 g", "Ground chicken: 600 g", "Basmati rice: 800 g", "Plain yogurt: 550 g", "Yellow onion: 5", "Thick poha (flattened rice): 250 g"],
  },
  {
    week: "Week of Mon Nov 30 – Sun Dec 6, 2026",
    finished: "List finished Sunday, December 6",
    meals: "Slow Mutton Rogan Josh · Masala Dosa with Potato Filling · Samosa Chaat · Lauki (Bottle Gourd) Curry",
    bought: ["Mutton, bone-in: 900 g", "Yukon Gold potatoes: 500 g", "Dosa batter: 500 g", "Vegetable samosas: 4", "Bottle gourd (lauki): 1", "Chickpeas, canned: 400 g"],
  },
];
