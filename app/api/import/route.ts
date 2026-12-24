// Turns pasted text, a photo, a screenshot, a PDF or a website link into recipe drafts. Signed-in
// people only (guests included). A reply from Meta's Muse (Instagram) is read without AI too. Gemini copies the recipes out (or, for most recipe websites, the
// recipe is read from the data the site publishes, with no AI), our own check clears anything that
// isn't in the source, and the results are saved straight into the family's recipe book, with any
// gaps marked. One with no name waits as a draft until the person names it. The text, file or page itself is never stored; for links, the address is.
import { extractRecipes, GeminiError, readVideo, type Source } from "@/lib/gemini";
import { checkRecipe, type CheckedRecipe, type RawRecipe } from "@/lib/importCheck";
import { checkUrl, fetchPage, PageError } from "@/lib/fetchPage";
import { readableText, recipesFromStructuredData } from "@/lib/recipePage";
import { MuseError, readMuseReply } from "@/lib/museImport";
import { MAX_DRAFTS, saveMuseDrafts } from "@/lib/museSave";
import { saveImports } from "@/lib/saveImports";
import { compareReadings, isYouTube, MAX_VIDEO_MINUTES, videoId } from "@/lib/youtube";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 60;

const MAX_TEXT = 20_000;
const MAX_MUSE = 200_000;
// Vercel refuses request bodies over 4.5 MB, so files stay under 4 MB. Photos are made smaller in
// the browser before they're sent, so this only limits PDFs and photos that can't be shrunk.
const MAX_FILE = 4 * 1024 * 1024;
const MAX_PDF_PAGES = 10;
// Added when the reader was asked but nothing came of it, so the count going down isn't a surprise.
const COUNTED = " It still counted as one of today's imports.";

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

type Input =
  | { source: Source; kind: "text" | "photo" | "pdf" }
  | { url: URL; kind: "link"; video?: string }
  | { muse: string; kind: "muse" }
  | { error: string; status: number };

const PAGE_ERRORS: Record<PageError["reason"], string> = {
  bad_url: "That doesn't look like a web address. Copy it from your browser's address bar.",
  private: "That address isn't a public web page.",
  refused: "That site didn't let us read the page. Copy the recipe and paste it instead.",
  not_found: "That page wasn't found. Check the link.",
  not_html: "That link isn't a web page. If it's a PDF or a photo, use the Photo or PDF option.",
  too_big: "That page is too big to read. Copy the recipe and paste it instead.",
  timeout: "That site took too long to answer. Try again, or paste the recipe instead.",
  unreachable: "We couldn't open that page. Check the link, or paste the recipe instead.",
};

// Sites that only show recipes to signed-in visitors or inside videos.
const UNSUPPORTED: [RegExp, string][] = [
  [/(^|\.)instagram\.com$/, "Instagram posts can't be read from a link. Copy the caption and paste it instead."],
  [/(^|\.)tiktok\.com$/, "TikTok videos can't be read from a link. If the recipe is in the caption, paste that instead."],
  [/(^|\.)(facebook\.com|fb\.watch)$/, "Facebook posts can't be read from a link. Copy the recipe and paste it instead."],
];

/**
 * The same recipe page however it was shared: no #anchor, no tracking tags, no trailing slash,
 * host in lower case, http and https treated alike.
 */
function canonicalUrl(url: URL): string {
  const u = new URL(url.toString());
  u.hash = "";
  u.hostname = u.hostname.toLowerCase();
  u.protocol = "https:";
  if (u.pathname.length > 1) u.pathname = u.pathname.replace(/\/+$/, "");
  for (const k of [...u.searchParams.keys()]) {
    if (/^(utm_|fbclid$|gclid$|mc_|igsh|si$|ref$|ref_)/i.test(k)) u.searchParams.delete(k);
  }
  return u.toString().slice(0, 2000);
}

async function readInput(request: Request): Promise<Input> {
  const type = request.headers.get("content-type") ?? "";
  if (type.startsWith("application/json")) {
    let text = "";
    let link = "";
    let muse = "";
    try {
      const body = (await request.json()) as { text?: unknown; url?: unknown; muse?: unknown };
      text = typeof body.text === "string" ? body.text.trim() : "";
      link = typeof body.url === "string" ? body.url.trim() : "";
      muse = typeof body.muse === "string" ? body.muse.trim() : "";
    } catch {
      return { error: "That didn't come through. Try again.", status: 400 };
    }
    if (muse) {
      if (muse.length > MAX_MUSE) return { error: "That's too long. Ask Muse for fewer posts at a time.", status: 400 };
      return { muse, kind: "muse" };
    }
    if (link) {
      let url: URL;
      try {
        url = checkUrl(/^https?:\/\//i.test(link) ? link : "https://" + link);
      } catch (e) {
        return { error: PAGE_ERRORS[e instanceof PageError ? e.reason : "bad_url"], status: 400 };
      }
      const blocked = UNSUPPORTED.find(([re]) => re.test(url.hostname.toLowerCase()));
      if (blocked) return { error: blocked[1], status: 400 };
      if (isYouTube(url.hostname)) {
        const video = videoId(url);
        if (!video) return { error: "That YouTube link isn't to one video. Open the video and copy its link.", status: 400 };
        return { url: new URL("https://www.youtube.com/watch?v=" + video), kind: "link", video };
      }
      return { url, kind: "link" };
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

/** The family the person is adding to. Sent as a header, so it's the same for text and files. */
function familyOf(request: Request): string | null {
  const id = request.headers.get("x-family") ?? "";
  return /^[0-9a-f-]{36}$/i.test(id) ? id : null;
}

export async function POST(request: Request) {
  // Only from our own pages. Browsers don't send sign-in cookies along with posts from other sites,
  // and this also turns away any request that says it came from somewhere else.
  const origin = request.headers.get("origin");
  if (origin && (!URL.canParse(origin) || new URL(origin).host !== request.headers.get("host"))) {
    return reply(403, { error: "Add recipes from The Family Kitchen itself." });
  }

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims?.sub) return reply(401, { error: "Sign in to add recipes." });

  const input = await readInput(request);
  if ("error" in input) return reply(input.status, { error: input.error });

  // No room for more drafts? Say so now, before an import is used up.
  const waitingNow = await supabase.rpc("my_draft_count");
  if (!waitingNow.error && (waitingNow.data as number) >= MAX_DRAFTS) {
    return reply(409, { error: `You have ${MAX_DRAFTS} recipes waiting under Not saved yet. Save or discard some first.` });
  }

  if (input.kind === "muse") return importMuse(supabase, input.muse, familyOf(request));

  let source: Source | null = "source" in input ? input.source : null;
  let fromPage: { recipes: RawRecipe[]; sourceText: string } | null = null;
  let sourceUrl: string | null = null;
  let label = input.kind === "text" ? "Pasted text" : input.kind === "pdf" ? "PDF" : "Photo";

  if (input.kind === "link") {
    // Already added? Each link is imported once, so a collection can be re-imported without copies.
    sourceUrl = canonicalUrl(input.url);
    const [had, waiting] = await Promise.all([
      supabase.from("imported_sources").select("source_url").eq("source_url", sourceUrl).maybeSingle(),
      supabase.from("recipe_drafts").select("id").eq("source_url", sourceUrl).limit(1),
    ]);
    if (had.error || waiting.error) return reply(500, { error: "Something went wrong on our side. Try again in a moment." });
    if (had.data) return reply(409, { error: "You've already added the recipe from that link." });
    if (waiting.data?.length) return reply(409, { error: "That recipe is already waiting below, under Not saved yet." });

    label = input.url.hostname.replace(/^www\./i, "").slice(0, 140);
  }

  const video = "video" in input ? input.video : undefined;
  if (input.kind === "link" && !video) {
    let html: string;
    try {
      html = (await fetchPage(input.url)).html;
    } catch (e) {
      return reply(502, { error: PAGE_ERRORS[e instanceof PageError ? e.reason : "unreachable"] });
    }
    // Most recipe sites publish the recipe as data for search engines: read that, no AI needed.
    fromPage = recipesFromStructuredData(html);
    if (!fromPage) {
      const text = readableText(html);
      if (text.length < 200) {
        return reply(422, { error: "We couldn't find a recipe on that page. Copy the recipe and paste it instead." });
      }
      source = { text };
    }
  }

  let left: number | null = null;
  let checked: CheckedRecipe[];
  const check = (r: { recipes: RawRecipe[]; sourceText: string }) => r.recipes.map((x) => checkRecipe(x, r.sourceText));
  if (fromPage) {
    checked = check(fromPage);
    const l = await supabase.rpc("ai_imports_left");
    left = l.error ? null : (l.data as number);
  } else {
    // Use up one of today's imports before calling Gemini, so the limit holds even if many
    // requests arrive at once.
    const claim = await supabase.rpc("claim_ai_import");
    if (claim.error) {
      if (claim.error.message.includes("person_limit")) {
        return reply(429, { error: "You've used all of today's imports. They reset at midnight Pacific time. Most website links and Instagram recipes still work.", left: 0 });
      }
      if (claim.error.message.includes("site_limit")) {
        return reply(429, { error: "The whole site has used up today's imports. They reset at midnight Pacific time. Most website links and Instagram recipes still work.", left: 0 });
      }
      return reply(500, { error: "Something went wrong on our side. Try again in a moment." });
    }
    left = claim.data as number;

    try {
      checked = video ? compareReadings(...(await readVideo(video))) : check(await extractRecipes(source!));
    } catch (e) {
      const reason = e instanceof GeminiError ? e.reason : "failed";
      const error =
        reason === "not_public" ? "We couldn't open that video. Check the link, and that the video is public."
        : reason === "long_video" ? `That video is longer than ${MAX_VIDEO_MINUTES} minutes. If the recipe is in its description, paste that instead.`
        : reason === "busy" && video ? "We can't read videos right now. Try again in a minute, or tomorrow if it still doesn't work."
        : reason === "busy" ? "The recipe reader is busy right now. Try again in a minute."
        : reason === "blocked" ? "The recipe reader wouldn't read that."
        : reason === "too_long" ? "That's too much to read at once. Try one recipe at a time."
        : "The recipe reader didn't answer. Try again in a moment.";
      return reply(502, { error: error + COUNTED, left });
    }
  }

  checked = checked.filter((r) => r.ingredients.length || r.steps.length);
  if (!checked.length) {
    const error =
      input.kind === "text" ? "We couldn't find a recipe in that text. Check it has ingredients or steps."
      : video ? "We couldn't find a recipe in that video. If it's in the description, paste that instead."
      : input.kind === "link" ? "We couldn't find a recipe on that page. Copy the recipe and paste it instead."
      : "We couldn't read a recipe in that file. Try a clearer photo, or one with the ingredients and steps in view.";
    return reply(422, { error: fromPage ? error : error + COUNTED, left });
  }

  const { data: drafts, error } = await supabase.from("recipe_drafts").insert(
    checked.map((r) => ({
      source_kind: input.kind,
      source_url: sourceUrl,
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
  ).select("id");
  if (error) {
    return reply(500, { error: "We read the recipe but couldn't save it. Try again in a moment.", left });
  }
  const saved = await saveImports(supabase, (drafts as { id: string }[]).map((d) => d.id), familyOf(request));
  return reply(200, { ...saved, left, noAi: !!fromPage });
}

/**
 * Saves the recipes in a Muse reply. No AI of ours runs, so it doesn't use up an import.
 * Posts already added (or still waiting to be saved) are skipped, so a collection can be
 * imported again as it grows.
 */
async function importMuse(supabase: Awaited<ReturnType<typeof createClient>>, text: string, familyId: string | null) {
  let read: ReturnType<typeof readMuseReply>;
  try {
    read = readMuseReply(text);
  } catch (e) {
    return reply(422, { error: e instanceof MuseError ? e.message : "We couldn't read that reply. Paste it again." });
  }
  if (!read.drafts.length) return reply(422, { error: "There was no recipe in what Muse sent back." });

  let saved: Awaited<ReturnType<typeof saveMuseDrafts>>;
  try {
    saved = await saveMuseDrafts(supabase, read.drafts, true);
  } catch {
    return reply(500, { error: "We read the recipes but couldn't save them. Try again in a moment." });
  }
  const skipped = saved.skipped.length;
  if (!saved.added.length) {
    return reply(409, { error: skipped === 1 ? "You've already added that recipe." : "You've already added all of these recipes." });
  }
  const result = await saveImports(supabase, saved.ids, familyId);
  return reply(200, { ...result, skipped, empty: read.empty, noAi: true, muse: true });
}
