// Reads the reply Meta's Muse gives to our Instagram prompt (format "family-kitchen-import-v1"),
// with no AI of our own. Muse won't copy a creator's whole caption, so its source_text holds only
// the ingredient lines, and its steps are its own summary. So:
// - ingredients are checked against source_text, exactly as for every other import;
// - the title, servings, time, cuisine and steps are kept as Muse gave them;
// - every draft says, in its description, that the steps are Muse's summary and not the creator's
//   words (or, for a recipe only spoken in a video, that nothing could be checked).

import { checkIngredients, missingFrom, parseMinutes, parseServings, splitAmount, type CheckedRecipe, type DraftIngredient } from "./importCheck";
import { aisleFor } from "./recipePage";
import type { Category } from "./types";

export const MUSE_FORMAT = "family-kitchen-import-v1";
export const MAX_MUSE_RECIPES = 20;

export type MuseDraft = CheckedRecipe & { description: string; sourceUrl: string | null; label: string };

export class MuseError extends Error {}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** One post's address, written the same way however it was shared: /reel/ and /p/ are the same post. */
export function instagramPost(raw: string): string | null {
  const m = raw.match(/^https?:\/\/(?:www\.|m\.)?instagram\.com\/(?:[A-Za-z0-9._]+\/)?(?:p|reels?|tv)\/([A-Za-z0-9_-]{5,40})/i);
  return m ? `https://www.instagram.com/p/${m[1]}` : null;
}

/** The JSON in Muse's reply, even with a sentence before it or a ```json fence around it. */
function parseReply(reply: string): unknown[] {
  const start = reply.indexOf("{");
  const end = reply.lastIndexOf("}");
  if (start < 0) throw new MuseError("That doesn't look like Muse's reply. Paste the whole reply, including the part in curly brackets.");
  if (end <= start) throw new MuseError("Part of Muse's reply is missing. Copy the whole reply again and paste it here.");
  let data: { format?: unknown; recipes?: unknown };
  try {
    data = JSON.parse(reply.slice(start, end + 1));
  } catch {
    throw new MuseError("Part of Muse's reply is missing or changed. Copy the whole reply again and paste it here.");
  }
  if (data?.format !== MUSE_FORMAT || !Array.isArray(data.recipes)) {
    throw new MuseError("That reply isn't in the format we asked for. Copy the prompt again, give it to Muse, and paste its whole reply.");
  }
  if (!data.recipes.length) throw new MuseError("Muse didn't find any recipes in those posts.");
  if (data.recipes.length > MAX_MUSE_RECIPES) {
    throw new MuseError(`That's ${data.recipes.length} recipes. Add up to ${MAX_MUSE_RECIPES} at a time.`);
  }
  return data.recipes;
}

/** "under 5 minutes" or "about 1 hour" isn't one number, so it stays empty. */
function exactMinutes(text: string): number | null {
  if (/\b(under|about|around|over|up to|less|more|approx\w*|roughly|nearly|almost)\b|~|\+|</i.test(text)) return null;
  return text ? parseMinutes(text) : null;
}

function checkOne(r: Record<string, unknown>): MuseDraft {
  const sourceText = str(r.source_text, 20_000);
  const steps = (Array.isArray(r.steps) ? r.steps : [])
    .map((s) => str(s, 2000).replace(/^(step\s*)?\d{1,2}\s*[.):-]\s+/i, ""))
    .filter(Boolean)
    .slice(0, 60);
  const rawIngredients = (Array.isArray(r.ingredients) ? r.ingredients : [])
    .filter((i): i is Record<string, unknown> => !!i && typeof i === "object")
    .map((i) => {
      const name = str(i.name, 80);
      return { amount_text: str(i.amount, 80), name, aisle: aisleFor(name) };
    })
    .filter((i) => i.name)
    .slice(0, 100);

  // Spoken-only recipes come with no source_text (a line or two isn't enough to check against).
  const checkable = sourceText.length >= 20;
  const ingredients: DraftIngredient[] = checkable
    ? checkIngredients(rawIngredients, sourceText, steps.join("\n"))
    : rawIngredients.map((i) => ({
        name: i.name,
        category: i.aisle as Category,
        ...(i.amount_text ? splitAmount(i.amount_text) : { qty: null, unit: "", amountText: "", missing: true }),
      }));

  const servingsText = str(r.servings, 80);
  const sv = servingsText ? parseServings(servingsText) : { value: null, range: false };
  const fields = {
    title: str(r.title, 140) || null,
    servings: sv.value,
    minutes: exactMinutes(str(r.total_time, 80)),
    ingredients,
    steps,
  };

  const creator = str(r.creator, 40).replace(/^@?/, "@");
  const named = /^@[A-Za-z0-9._]{1,30}$/.test(creator) ? creator : null;
  const post = named ? `the post by ${named}` : "the post";
  const description = checkable
    ? steps.length
      ? `The ingredients were checked against ${post}. The steps are Muse's summary of the post, not the creator's own words, so check them against the post before you cook.`
      : `The ingredients were checked against ${post}.`
    : `Muse wrote this recipe from what's said or shown in the video. None of it could be checked against the creator's own words, so check it against the post before you cook.`;

  return {
    ...fields,
    cuisine: str(r.cuisine, 40) || null,
    ...missingFrom(fields, { servingsRange: sv.range, yieldText: "yieldText" in sv ? sv.yieldText : undefined }),
    description,
    sourceUrl: instagramPost(str(r.post_url, 500)),
    label: (named ? `${named} on Instagram` : "Instagram").slice(0, 140),
  };
}

/** Every recipe in Muse's pasted reply, read and checked. */
export function readMuseReply(reply: string) {
  return readMuseRecipes(parseReply(reply));
}

/** Recipes from Muse, read and checked. Ones with no ingredients and no steps are left out. */
export function readMuseRecipes(list: unknown[]): { drafts: MuseDraft[]; empty: number } {
  const recipes = list.filter((r): r is Record<string, unknown> => !!r && typeof r === "object");
  const drafts = recipes.map(checkOne).filter((d) => d.ingredients.length || d.steps.length);
  return { drafts, empty: recipes.length - drafts.length };
}
