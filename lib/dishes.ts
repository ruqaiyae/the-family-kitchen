// "I made this": logging dishes, their photos, and choosing a recipe's cover.
import { createClient } from "@/lib/supabase/client";
import { BUCKET } from "./dishPhotoFiles";
import { photoLinks } from "./dishPhotos";
import { KitchenError, mustChange } from "./kitchen";
import { imageFor } from "./sampleImages";
import type { Dish } from "./types";

export const DISH = "id, recipe_id, cook_id, placeholder_name, title, cooked_on, photo_path, profiles(display_name)";

export type DishRow = {
  id: string; recipe_id: string | null; cook_id: string | null; placeholder_name: string | null; title: string;
  cooked_on: string; photo_path: string | null; profiles: { display_name: string } | null;
};

export async function toDishes(rows: DishRow[]): Promise<Dish[]> {
  const uploaded = rows.flatMap((d) => (d.photo_path && !d.photo_path.startsWith("sample/") ? d.photo_path : []));
  const links = await photoLinks(uploaded);
  return rows.map((d) => ({
    id: d.id,
    recipeId: d.recipe_id,
    cookId: d.cook_id,
    // You can only see the names of people you share a family with, so no name means they've left.
    cook: d.placeholder_name ?? (d.profiles ? d.profiles.display_name || "A family member" : "A past member"),
    title: d.title,
    on: d.cooked_on,
    photo: d.photo_path ? (links.get(d.photo_path) ?? imageFor(d.photo_path)) : null,
    samplePhoto: !!d.photo_path?.startsWith("sample/"),
    photoPath: d.photo_path,
  }));
}

/** The latest times a recipe was cooked, newest first. */
export async function loadDishes(recipeId: string): Promise<Dish[]> {
  const { data, error } = await createClient()
    .from("cooked_dishes")
    .select(DISH)
    .eq("recipe_id", recipeId)
    .order("cooked_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(60);
  if (error) throw new KitchenError(error.message);
  return toDishes((data ?? []) as unknown as DishRow[]);
}

/** Uploads a photo, runs the save that uses it, and takes the file away again if that save fails. */
async function withPhoto(photo: Blob | null, familyId: string, me: string, save: (path: string | null) => Promise<{ error: { message: string } | null }>) {
  const files = createClient().storage.from(BUCKET);
  let path: string | null = null;
  if (photo) {
    path = `${familyId}/${me}/${crypto.randomUUID()}.jpg`;
    const { error } = await files.upload(path, photo, { contentType: "image/jpeg", cacheControl: "31536000" });
    // The access rules refuse a photo once someone has reached their limit.
    if (error) throw new KitchenError(/row-level security/i.test(error.message) ? "photo_limit" : error.message);
  }
  let failed: string | null = null;
  try {
    failed = (await save(path)).error?.message ?? null;
  } catch {
    failed = "offline";
  }
  if (failed) {
    if (path) await files.remove([path]).catch(() => {});
    throw new KitchenError(failed);
  }
}

export async function logDish(recipeId: string, familyId: string, me: string, day: string, photo: Blob | null) {
  await withPhoto(photo, familyId, me, async (path) => createClient().rpc("log_dish", { rid: recipeId, day, photo: path }));
}

export async function addDishPhoto(dishId: string, familyId: string, me: string, photo: Blob) {
  await withPhoto(photo, familyId, me, async (path) => createClient().rpc("add_dish_photo", { did: dishId, photo: path }));
}

export async function deleteDish(dish: Dish) {
  mustChange(await createClient().from("cooked_dishes").delete().eq("id", dish.id).select("id"));
  // Nobody can open the photo once its dish is gone. If removing the file fails, the daily clean-up gets it.
  if (dish.photoPath && !dish.samplePhoto) await createClient().storage.from(BUCKET).remove([dish.photoPath]).catch(() => {});
}

/** Uses a dish's photo as the recipe's cover, or (null) goes back to the recipe's own picture. */
export async function setCover(recipeId: string, dishId: string | null) {
  mustChange(await createClient().from("recipes").update({ cover_dish: dishId }).eq("id", recipeId).select("id"));
}
