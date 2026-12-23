// The rewards page: my cooking log, badges and the family scoreboard. Everything is worked out from
// logged dishes, so nothing here can drift from what people really cooked.
import { createClient } from "@/lib/supabase/client";
import { DISH, toDishes, type DishRow } from "./dishes";
import { KitchenError } from "./kitchenError";
import type { Dish } from "./types";

export type Score = { memberId: string; userId: string | null; name: string; thisMonth: number; lastMonth: number; allTime: number };

/** What the badges count: every dish I've logged, in any family. */
export type MyTotals = { dishes: number; photos: number; cuisines: number; fullWeeks: number };

export type Badge = { key: string; name: string; how: string; icon: "dish" | "photo" | "crown" | "week" | string; have: number; need: number };

export const LOG_PAGE = 24;

/** Everyone in the family now, with their dishes that have a photo. Highest this month first. */
export async function loadScoreboard(familyId: string, today: string): Promise<Score[]> {
  const { data, error } = await createClient().rpc("family_scoreboard", { fid: familyId, today });
  if (error) throw new KitchenError(error.message);
  type Row = { member_id: string; user_id: string | null; name: string | null; this_month: number; last_month: number; all_time: number };
  return ((data ?? []) as Row[]).map((r) => ({
    memberId: r.member_id,
    userId: r.user_id,
    name: r.name || "A family member",
    thisMonth: r.this_month,
    lastMonth: r.last_month,
    allTime: r.all_time,
  }));
}

export async function loadMyTotals(me: string): Promise<MyTotals> {
  const supabase = createClient();
  const weeks = await supabase.from("full_weeks").select("week_start", { count: "exact", head: true });
  if (weeks.error) throw new KitchenError(weeks.error.message);
  let dishes = 0;
  let photos = 0;
  const cuisines = new Set<string>();
  // Supabase returns at most 1,000 rows at a time.
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from("cooked_dishes").select("cuisine, photo_path").eq("cook_id", me).order("id").range(from, from + 999);
    if (error) throw new KitchenError(error.message);
    for (const d of data) {
      dishes++;
      if (d.photo_path) photos++;
      const c = d.cuisine?.trim().toLowerCase();
      if (c) cuisines.add(c);
    }
    if (data.length < 1000) break;
  }
  return { dishes, photos, cuisines: cuisines.size, fullWeeks: weeks.count ?? 0 };
}

/** Part of my log, newest first, and whether there's more after it. */
export async function loadMyLog(me: string, from: number, size = LOG_PAGE): Promise<{ dishes: Dish[]; more: boolean }> {
  const { data, error } = await createClient()
    .from("cooked_dishes")
    .select(DISH)
    .eq("cook_id", me)
    .order("cooked_on", { ascending: false })
    .order("created_at", { ascending: false })
    .order("id")
    .range(from, from + size);
  if (error) throw new KitchenError(error.message);
  const rows = (data ?? []) as unknown as DishRow[];
  return { dishes: await toDishes(rows.slice(0, size)), more: rows.length > size };
}

/** Whoever has the most, by the given count. Ties share it; nobody has it at zero. */
export function leaders(scores: Score[], by: "thisMonth" | "lastMonth" | "allTime"): Score[] {
  const best = Math.max(0, ...scores.map((s) => s[by]));
  return best ? scores.filter((s) => s[by] === best) : [];
}

export function badgesFor(t: MyTotals, scores: Score[], me: string, familyName: string): Badge[] {
  // Being first only means something next to someone else.
  const mostCooked = scores.length > 1 && leaders(scores, "allTime").some((s) => s.userId === me);
  return [
    { key: "first-dish", name: "First dish", how: "Log a dish you cooked", icon: "dish", have: t.dishes, need: 1 },
    { key: "first-photo", name: "First photo", how: "Add a photo of a dish", icon: "photo", have: t.photos, need: 1 },
    ...[10, 25, 50].map((n) => ({ key: "dishes-" + n, name: n + " dishes", how: `Log ${n} dishes`, icon: String(n), have: t.dishes, need: n })),
    { key: "cuisines-5", name: "5 cuisines", how: "Cook recipes from 5 cuisines", icon: "5", have: t.cuisines, need: 5 },
    { key: "full-week", name: "Full week cooked", how: "Cook every main you planned in a week, with 5 or more planned", icon: "week", have: t.fullWeeks, need: 1 },
    { key: "most-cooked", name: "Most cooked", how: `Have the most dishes with a photo in ${familyName}`, icon: "crown", have: mostCooked ? 1 : 0, need: 1 },
  ];
}
