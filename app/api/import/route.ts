// Turns pasted text into recipe drafts. Signed-in people only (guests included), within the
// daily limits. Gemini copies the recipes out, our own check clears anything that isn't in the
// text, and the results are saved as drafts the person reviews before they become recipes.
// The text itself is not stored.
import { extractRecipes, GeminiError } from "@/lib/gemini";
import { checkRecipe } from "@/lib/importCheck";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 60;

const MAX_TEXT = 20_000;

function reply(status: number, body: Record<string, unknown>) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  // Only JSON from our own pages. Other sites can't send JSON with someone's cookies without the
  // browser asking first, so this also stops another site from using up a person's imports.
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return reply(415, { error: "Send the text as JSON." });
  }
  let text = "";
  try {
    const body = (await request.json()) as { text?: unknown };
    text = typeof body.text === "string" ? body.text.trim() : "";
  } catch {
    return reply(400, { error: "That didn't come through. Try again." });
  }
  if (text.length < 20) return reply(400, { error: "Paste a little more of the recipe: at least a line or two." });
  if (text.length > MAX_TEXT) {
    return reply(400, { error: `That's too long to read at once. Paste one recipe at a time (up to ${MAX_TEXT.toLocaleString("en")} characters).` });
  }

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims?.sub) return reply(401, { error: "Sign in to add recipes." });

  // Use up one of today's imports before calling Gemini, so the limit holds even if many
  // requests arrive at once.
  const claim = await supabase.rpc("claim_ai_import");
  if (claim.error) {
    if (claim.error.message.includes("person_limit")) {
      return reply(429, { error: "You've used all of today's imports. They reset at midnight Pacific time.", left: 0 });
    }
    if (claim.error.message.includes("site_limit")) {
      return reply(429, { error: "The site has used all of today's imports. Try again tomorrow, or type the recipe in." });
    }
    return reply(500, { error: "Something went wrong on our side. Try again in a moment." });
  }
  const left = claim.data as number;

  let raw;
  try {
    raw = await extractRecipes(text);
  } catch (e) {
    const reason = e instanceof GeminiError ? e.reason : "failed";
    const error =
      reason === "busy" ? "The recipe reader is busy right now. Try again in a minute."
      : reason === "blocked" ? "The recipe reader wouldn't read that text."
      : "The recipe reader didn't answer. Try again in a moment.";
    return reply(502, { error, left });
  }

  const checked = raw.map((r) => checkRecipe(r, text)).filter((r) => r.ingredients.length || r.steps.length);
  if (!checked.length) {
    return reply(422, { error: "We couldn't find a recipe in that text. Check it has ingredients or steps.", left });
  }

  const { error } = await supabase.from("recipe_drafts").insert(
    checked.map((r) => ({
      source_kind: "text",
      source_label: "Pasted text",
      title: r.title,
      servings: r.servings,
      minutes: r.minutes,
      cuisine: r.cuisine,
      ingredients: r.ingredients,
      steps: r.steps,
      incomplete: r.incomplete,
      missing_note: r.missingNote,
    })),
  );
  if (error) {
    return reply(500, { error: "We read the recipe but couldn't save the draft. You may have too many drafts waiting.", left });
  }
  return reply(200, { added: checked.length, left });
}
