// Turns pasted text, a photo, a screenshot or a PDF into recipe drafts. Signed-in people only
// (guests included), within the daily limits. Gemini copies the recipes out, our own check clears
// anything that isn't in the source, and the results are saved as drafts the person reviews before
// they become recipes. The text or file itself is never stored.
import { extractRecipes, GeminiError, type Source } from "@/lib/gemini";
import { checkRecipe } from "@/lib/importCheck";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 60;

const MAX_TEXT = 20_000;
// Vercel refuses request bodies over 4.5 MB, so files stay under 4 MB. Photos are made smaller in
// the browser before they're sent, so this only limits PDFs and photos that can't be shrunk.
const MAX_FILE = 4 * 1024 * 1024;
const MAX_PDF_PAGES = 10;

function reply(status: number, body: Record<string, unknown>) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

/** What a file really is, from its first bytes (never from its name or the type the browser claims). */
function sniff(b: Uint8Array): { mimeType: string; kind: "photo" | "pdf" } | null {
  const ascii = (from: number, to: number) => String.fromCharCode(...b.subarray(from, to));
  if (ascii(0, 5) === "%PDF-") return { mimeType: "application/pdf", kind: "pdf" };
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { mimeType: "image/jpeg", kind: "photo" };
  if (b[0] === 0x89 && ascii(1, 4) === "PNG") return { mimeType: "image/png", kind: "photo" };
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return { mimeType: "image/webp", kind: "photo" };
  if (ascii(4, 8) === "ftyp" && ["heic", "heix", "hevc", "heim", "heis", "mif1", "msf1"].includes(ascii(8, 12))) {
    return { mimeType: "image/heic", kind: "photo" };
  }
  return null;
}

/** Rough page count from the PDF's page entries. 0 when it can't tell (then Gemini's own limits apply). */
function pdfPages(b: Uint8Array): number {
  return (Buffer.from(b).toString("latin1").match(/\/Type\s*\/Page(?![a-zA-Z])/g) ?? []).length;
}

type Input = { source: Source; kind: "text" | "photo" | "pdf" } | { error: string; status: number };

async function readInput(request: Request): Promise<Input> {
  const type = request.headers.get("content-type") ?? "";
  if (type.startsWith("application/json")) {
    let text = "";
    try {
      const body = (await request.json()) as { text?: unknown };
      text = typeof body.text === "string" ? body.text.trim() : "";
    } catch {
      return { error: "That didn't come through. Try again.", status: 400 };
    }
    if (text.length < 20) return { error: "Paste a little more of the recipe: at least a line or two.", status: 400 };
    if (text.length > MAX_TEXT) {
      return { error: `That's too long to read at once. Paste one recipe at a time (up to ${MAX_TEXT.toLocaleString("en")} characters).`, status: 400 };
    }
    return { source: { text }, kind: "text" };
  }

  if (type.startsWith("multipart/form-data")) {
    if (Number(request.headers.get("content-length") ?? 0) > MAX_FILE + 64 * 1024) {
      return { error: "That file is too big. Files can be up to 4 MB.", status: 413 };
    }
    let file: FormDataEntryValue | null;
    try {
      file = (await request.formData()).get("file");
    } catch {
      return { error: "That file didn't come through. Try again.", status: 400 };
    }
    if (!(file instanceof File) || !file.size) return { error: "Choose a photo, screenshot or PDF first.", status: 400 };
    if (file.size > MAX_FILE) return { error: "That file is too big. Files can be up to 4 MB.", status: 413 };
    const data = new Uint8Array(await file.arrayBuffer());
    const found = sniff(data);
    if (!found) return { error: "That isn't a file we can read. Use a photo (JPEG, PNG, WebP or HEIC) or a PDF.", status: 415 };
    if (found.kind === "pdf" && pdfPages(data) > MAX_PDF_PAGES) {
      return { error: `That PDF has more than ${MAX_PDF_PAGES} pages. Save just the recipe's pages and try again.`, status: 413 };
    }
    return { source: { file: { mimeType: found.mimeType, data } }, kind: found.kind };
  }

  return { error: "Send text or a file.", status: 415 };
}

export async function POST(request: Request) {
  // Only from our own pages. Browsers don't send sign-in cookies along with posts from other sites,
  // and this also turns away any request that says it came from somewhere else.
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== request.headers.get("host")) {
    return reply(403, { error: "Add recipes from The Family Kitchen itself." });
  }

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims?.sub) return reply(401, { error: "Sign in to add recipes." });

  const input = await readInput(request);
  if ("error" in input) return reply(input.status, { error: input.error });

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

  let result;
  try {
    result = await extractRecipes(input.source);
  } catch (e) {
    const reason = e instanceof GeminiError ? e.reason : "failed";
    const error =
      reason === "busy" ? "The recipe reader is busy right now. Try again in a minute."
      : reason === "blocked" ? "The recipe reader wouldn't read that."
      : "The recipe reader didn't answer. Try again in a moment.";
    return reply(502, { error, left });
  }

  const checked = result.recipes
    .map((r) => checkRecipe(r, result.sourceText))
    .filter((r) => r.ingredients.length || r.steps.length);
  if (!checked.length) {
    const error =
      input.kind === "text" ? "We couldn't find a recipe in that text. Check it has ingredients or steps."
      : "We couldn't read a recipe in that file. Try a clearer photo, or one with the ingredients and steps in view.";
    return reply(422, { error, left });
  }

  const label = input.kind === "text" ? "Pasted text" : input.kind === "pdf" ? "PDF" : "Photo";
  const { error } = await supabase.from("recipe_drafts").insert(
    checked.map((r) => ({
      source_kind: input.kind,
      source_label: label,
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
