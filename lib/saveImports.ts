// Imported recipes are saved straight into the family's book (supabase/migrations/20261225000000_direct_save.sql).
import type { SupabaseClient } from "@supabase/supabase-js";

/** `waiting` is how many of these couldn't be saved yet, usually because the source gave no name. */
export type SaveResult = { recipes: string[]; saved: number; waiting: number; why: "no_family" | "choose_family" | "daily_limit" | "failed" | null };

/** Saves these drafts into this family. Null means nothing was saved, and all of them still wait. */
export async function saveImports(supabase: SupabaseClient, ids: string[], familyId: string | null): Promise<SaveResult> {
  const { data, error } = await supabase.rpc("save_imports", { ids, fid: familyId });
  if (error) return { recipes: [], saved: 0, waiting: ids.length, why: "failed" };
  return { ...(data as SaveResult), recipes: (data as SaveResult).recipes ?? [] };
}

/** The same for a connected app, which can't name drafts or a family: every Muse draft is saved. */
export async function saveMuseImports(supabase: SupabaseClient): Promise<SaveResult | null> {
  const { data, error } = await supabase.rpc("save_imports", {});
  return error ? null : { recipes: [], ...(data as Omit<SaveResult, "recipes">) };
}
