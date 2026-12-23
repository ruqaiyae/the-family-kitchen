// Adds recipes from Muse as drafts, ready to be saved into the family's book, however they arrived: pasted by the person, or sent by Muse
// through the connection (app/mcp). Posts already added, or still waiting to be saved, are
// skipped, so a collection can be imported again as it grows.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { MuseDraft } from "./museImport";

/** The most drafts one person can have waiting. The same number as the database's own rule. */
export const MAX_DRAFTS = 300;

/** Which of these posts this person has already added or has waiting. */
export async function knownPosts(supabase: SupabaseClient, urls: string[]): Promise<Set<string>> {
  if (!urls.length) return new Set();
  const { data, error } = await supabase.rpc("known_posts", { urls });
  if (error) throw new Error(error.message);
  return new Set(data as string[]);
}

/** `ids` are the new drafts' ids. A connected app isn't allowed to read them, so it must not ask. */
export async function saveMuseDrafts(
  supabase: SupabaseClient,
  drafts: MuseDraft[],
  wantIds = false,
): Promise<{ added: MuseDraft[]; skipped: MuseDraft[]; ids: string[] }> {
  const seen = await knownPosts(supabase, [...new Set(drafts.map((d) => d.sourceUrl).filter((u): u is string => !!u))]);
  const added: MuseDraft[] = [];
  const skipped: MuseDraft[] = [];
  for (const d of drafts) {
    if (d.sourceUrl && seen.has(d.sourceUrl)) {
      skipped.push(d);
      continue;
    }
    if (d.sourceUrl) seen.add(d.sourceUrl); // the same post twice in one go counts once
    added.push(d);
  }
  if (!added.length) return { added, skipped, ids: [] };

  const insert = supabase.from("recipe_drafts").insert(
    added.map((r) => ({
      source_kind: "muse",
      source_url: r.sourceUrl,
      source_label: r.label,
      title: r.title,
      description: r.description,
      servings: r.servings,
      minutes: r.minutes,
      cuisine: r.cuisine,
      ingredients: r.ingredients,
      steps: r.steps,
      incomplete: r.incomplete,
      missing_note: r.missingNote,
    })),
  );
  const { data, error } = wantIds ? await insert.select("id") : await insert;
  if (error) throw new Error(error.message);
  return { added, skipped, ids: ((data ?? []) as { id: string }[]).map((d) => d.id) };
}
