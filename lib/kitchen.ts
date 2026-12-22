// Reads and saves a signed-in person's kitchen: families, recipes, planner and grocery ticks.
// Runs in the browser with the publishable key; the database's access rules decide what comes back.
import { createClient } from "@/lib/supabase/client";
import { imageFor } from "./sampleImages";
import type { Category, Family, Ingredient, Marks, Me, Plan, Recipe, SlotKey } from "./types";

export type Kitchen = {
  me: Me;
  families: Family[];
  recipes: Recipe[];
  plannerId: string;
  /** Others on my planner (synced), by name. */
  partners: string[];
  /** Open requests from family members to share planners with me. */
  syncAsks: number;
  plan: Plan;
  marks: Marks;
};

type RecipeRow = {
  id: string; family_id: string; created_by: string | null; title: string; description: string;
  servings: number | null; minutes: number | null; cuisine: string | null; collection: string | null;
  meal_type: SlotKey | null; source_label: string | null; source_url: string | null; image_path: string | null;
  image_alt: string | null; healthy: boolean; ingredients: unknown; steps: unknown; incomplete: boolean; missing_note: string | null;
};

const CATEGORIES: Category[] = ["Produce", "Protein", "Dairy", "Bakery", "Pantry"];

function toIngredient(raw: unknown): Ingredient | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.name !== "string" || !o.name) return null;
  return {
    name: o.name,
    qty: typeof o.qty === "number" ? o.qty : null,
    unit: typeof o.unit === "string" ? o.unit : "",
    amountText: typeof o.amountText === "string" ? o.amountText : "",
    category: CATEGORIES.includes(o.category as Category) ? (o.category as Category) : "Pantry",
    ...(o.missing === true ? { missing: true } : {}),
  };
}

function toRecipe(r: RecipeRow): Recipe {
  return {
    id: r.id,
    familyId: r.family_id,
    createdBy: r.created_by,
    title: r.title,
    collection: r.collection ?? "",
    cuisine: r.cuisine ?? "",
    minutes: r.minutes,
    servings: r.servings,
    mealType: r.meal_type,
    healthy: r.healthy,
    img: imageFor(r.image_path),
    alt: r.image_alt ?? "",
    description: r.description,
    source: r.source_label ?? "",
    sourceUrl: r.source_url,
    ingredients: (Array.isArray(r.ingredients) ? r.ingredients : []).map(toIngredient).filter((i): i is Ingredient => !!i),
    steps: (Array.isArray(r.steps) ? r.steps : []).filter((s): s is string => typeof s === "string"),
    incomplete: r.incomplete,
    missingNote: r.missing_note,
  };
}

export class KitchenError extends Error {}

/** Everything the three pages need, in one go. Returns null when nobody is signed in. */
export async function loadKitchen(): Promise<Kitchen | null> {
  const supabase = createClient();
  const { data: auth } = await supabase.auth.getSession();
  const user = auth.session?.user;
  if (!user) return null;

  const [profile, fams, recipes, members, meals, marks, asks] = await Promise.all([
    supabase.from("profiles").select("display_name, is_guest").eq("id", user.id).maybeSingle(),
    supabase.from("family_members").select("role, joined_at, families(id, name, is_sample)").eq("user_id", user.id).order("joined_at"),
    supabase.from("recipes").select("*").order("created_at"),
    supabase.from("planner_members").select("planner_id, user_id, placeholder_name, profiles(display_name)").order("joined_at"),
    supabase.from("planned_meals").select("day, slot, recipe_id, servings"),
    supabase.from("grocery_marks").select("week_start, item_key, done, at_home, updated_at"),
    supabase.from("sync_requests").select("id", { count: "exact", head: true }).eq("to_user", user.id).eq("status", "pending"),
  ]);
  const failed = [profile, fams, recipes, members, meals, marks, asks].find((r) => r.error);
  if (failed?.error) throw new KitchenError(failed.error.message);

  type FamRow = { role: "owner" | "member"; families: { id: string; name: string; is_sample: boolean } | null };
  const families: Family[] = ((fams.data ?? []) as unknown as FamRow[]).flatMap((f) =>
    f.families ? [{ id: f.families.id, name: f.families.name, role: f.role, isSample: f.families.is_sample }] : [],
  );

  type MemberRow = { planner_id: string; user_id: string | null; placeholder_name: string | null; profiles: { display_name: string } | null };
  const memberRows = (members.data ?? []) as unknown as MemberRow[];
  const mine = memberRows.find((m) => m.user_id === user.id);
  if (!mine) throw new KitchenError("No planner found for this account.");
  const partners = memberRows
    .filter((m) => m.user_id !== user.id)
    .map((m) => m.placeholder_name ?? m.profiles?.display_name ?? "a family member");

  const plan: Plan = {};
  for (const m of meals.data ?? []) {
    (plan[m.day] ??= {})[m.slot as SlotKey] = { recipe: m.recipe_id, servings: m.servings };
  }
  const markMap: Marks = {};
  for (const g of marks.data ?? []) {
    (markMap[g.week_start] ??= {})[g.item_key] = { done: g.done, atHome: g.at_home, at: g.updated_at };
  }

  return {
    me: {
      id: user.id,
      name: profile.data?.display_name || (user.is_anonymous ? "Guest" : user.email?.split("@")[0] ?? "You"),
      isGuest: profile.data?.is_guest ?? !!user.is_anonymous,
    },
    families,
    recipes: ((recipes.data ?? []) as RecipeRow[]).map(toRecipe),
    plannerId: mine.planner_id,
    partners,
    syncAsks: asks.count ?? 0,
    plan,
    marks: markMap,
  };
}

/** "Explore as a guest": sign in as a temporary guest and make their copy of The Carter Family. */
export async function startGuest(localToday: string, captchaToken?: string): Promise<void> {
  const supabase = createClient();
  const { data } = await supabase.auth.getSession();
  if (!data.session?.user?.is_anonymous) {
    const { error } = await supabase.auth.signInAnonymously({ options: { captchaToken } });
    if (error) throw new KitchenError(error.status === 429 ? "busy" : error.code === "captcha_failed" ? "robot" : error.message);
  }
  const { error } = await supabase.rpc("start_guest_copy", { local_today: localToday });
  if (error) throw new KitchenError(error.message);
}

export async function ensureGuestCopy(localToday: string): Promise<void> {
  const { error } = await createClient().rpc("start_guest_copy", { local_today: localToday });
  if (error) throw new KitchenError(error.message);
}

export async function resetGuestPlanner(localToday: string): Promise<void> {
  const { error } = await createClient().rpc("reset_guest_planner", { local_today: localToday });
  if (error) throw new KitchenError(error.message);
}

export async function saveMeal(plannerId: string, me: string, day: string, slot: SlotKey, recipeId: string, servings: number) {
  const { error } = await createClient()
    .from("planned_meals")
    .upsert({ planner_id: plannerId, day, slot, recipe_id: recipeId, servings, added_by: me }, { onConflict: "planner_id,day,slot" });
  if (error) throw new KitchenError(error.message);
}

export async function deleteMeal(plannerId: string, day: string, slot: SlotKey) {
  const { error } = await createClient().from("planned_meals").delete().match({ planner_id: plannerId, day, slot });
  if (error) throw new KitchenError(error.message);
}

export async function saveMark(plannerId: string, weekStart: string, itemKey: string, done: boolean, atHome: boolean) {
  const { error } = await createClient()
    .from("grocery_marks")
    .upsert({ planner_id: plannerId, week_start: weekStart, item_key: itemKey, done, at_home: atHome }, { onConflict: "planner_id,week_start,item_key" });
  if (error) throw new KitchenError(error.message);
}

export async function clearTicks(plannerId: string, weekStart: string) {
  const { error } = await createClient()
    .from("grocery_marks")
    .update({ done: false })
    .match({ planner_id: plannerId, week_start: weekStart, done: true });
  if (error) throw new KitchenError(error.message);
}
