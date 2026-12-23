"use client";

// Add a recipe: paste text, a link, a photo or PDF, or Muse's reply for Instagram posts, and it's
// saved straight into the person's family. Anything the source didn't say stays empty and is listed
// in the recipe's "Incomplete" note, and the Edit button on the recipe fixes it. Only what can't be
// saved yet, such as a recipe with no name, waits here.
import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { collectionsOf } from "@/lib/data";
import type { DraftIngredient } from "@/lib/importCheck";
import { createClient } from "@/lib/supabase/client";
import type { SlotKey } from "@/lib/types";
import { useApp } from "./AppState";
import { Gate } from "./Gate";
import { saveImports, type SaveResult } from "@/lib/saveImports";
import { isYouTube, MAX_VIDEO_MINUTES } from "@/lib/youtube";
import { NEEDS_NAME, RecipeFields, useRecipeForm } from "./RecipeFields";

type DraftRow = {
  id: string;
  source_label: string | null;
  source_url: string | null;
  description: string;
  title: string | null;
  servings: number | null;
  minutes: number | null;
  cuisine: string | null;
  collection: string | null;
  meal_type: SlotKey | null;
  ingredients: DraftIngredient[];
  steps: string[];
  incomplete: boolean;
  missing_note: string | null;
};

export function AddRecipePage() {
  return (
    <Gate page="add">
      <Importer />
    </Gate>
  );
}

/** My drafts, oldest first, and how many imports I have left today. */
async function fetchDrafts(): Promise<{ drafts: DraftRow[] | null; left: number | null }> {
  const supabase = createClient();
  const [d, l] = await Promise.all([
    supabase
      .from("recipe_drafts")
      .select("id, source_label, source_url, description, title, servings, minutes, cuisine, collection, meal_type, ingredients, steps, incomplete, missing_note")
      .order("created_at"),
    supabase.rpc("ai_imports_left"),
  ]);
  return { drafts: d.error ? null : ((d.data ?? []) as DraftRow[]), left: l.error ? null : (l.data as number) };
}

function Importer() {
  const { me, families, activeFamily, setActiveFamilyId, recipeById, setOverlay, reload, toast } = useApp();
  const [added, setAdded] = useState<string[]>([]);
  const [savingAll, setSavingAll] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<DraftRow[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [left, setLeft] = useState<number | null>(null);

  const apply = useCallback((r: Awaited<ReturnType<typeof fetchDrafts>>) => {
    setLoadFailed(!r.drafts);
    if (r.drafts) setDrafts(r.drafts);
    if (r.left !== null) setLeft(r.left);
  }, []);
  // Only the newest load is shown, so a slow first load can't hide drafts that were just added.
  const latest = useRef(0);
  const loadDrafts = useCallback(() => {
    const n = ++latest.current;
    return fetchDrafts().then((r) => n === latest.current && apply(r));
  }, [apply]);

  useEffect(() => {
    const n = ++latest.current;
    fetchDrafts().then((r) => n === latest.current && apply(r));
  }, [apply]);

  const daily = me?.isGuest ? 3 : 20;
  // When a draft is saved or discarded its buttons go with it, so move on to the list's heading.
  const heading = useRef<HTMLHeadingElement | null>(null);
  const gone = (draftId: string) => {
    setDrafts((cur) => cur?.filter((x) => x.id !== draftId) ?? null);
    heading.current?.focus();
  };

  /** Shows what was just saved. One recipe opens straight away; several are listed. */
  async function showSaved(r: SaveResult) {
    if (r.recipes.length) {
      await reload();
      setAdded((cur) => [...r.recipes, ...cur]);
      if (r.recipes.length === 1 && !r.waiting) setOverlay({ kind: "recipe", recipeId: r.recipes[0] });
    }
  }

  async function saveAll() {
    // Only what's on the page, and only drafts with a name: the others need one first.
    const ids = (drafts ?? []).filter((d) => d.title?.trim()).map((d) => d.id);
    setSavingAll(true);
    setSaveError(null);
    const r = await saveImports(createClient(), ids, activeFamily?.id ?? null);
    await showSaved(r);
    await loadDrafts();
    setSavingAll(false);
    if (r.saved) toast(`Saved ${r.saved} ${r.saved === 1 ? "recipe" : "recipes"} to ${activeFamily?.name ?? "your family"}.`);
    if (r.why === "failed") setSaveError("Those didn't save. Check your connection and try again.");
    else if (r.why === "daily_limit") setSaveError(DAILY_LIMIT);
    heading.current?.focus();
  }

  const named = (drafts ?? []).filter((d) => d.title?.trim()).length;
  const justAdded = added.flatMap((rid) => recipeById(rid) ?? []);

  return (
    <section className="page add-page">
      <h1 className="page-title">Add a recipe</h1>
      <p className="lede">
        Paste a recipe, or add a link or a photo, and it&apos;s saved to your family&apos;s recipes. We only copy what&apos;s there: anything the recipe
        doesn&apos;t say is left empty and marked, never guessed.
      </p>

      {!families.length ? (
        <div className="empty">
          <p>Recipes are saved into a family&apos;s book, so start or join a family first.</p>
          <Link className="btn primary" href="/families">Start or join a family</Link>
        </div>
      ) : (
        <>
          {families.length > 1 && (
            <label className="field family-pick">
              Save to
              <select value={activeFamily?.id ?? ""} onChange={(e) => setActiveFamilyId(e.target.value)}>
                {families.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select>
            </label>
          )}
          <AddForms
            left={left}
            daily={daily}
            familyId={activeFamily?.id ?? null}
            familyName={activeFamily?.name ?? "your family"}
            onDone={async (n, saved) => {
              if (n !== null) setLeft(n);
              await Promise.all([loadDrafts(), saved ? showSaved(saved) : null]);
            }}
          />

          {justAdded.length > 0 && (
            <>
              <h2 className="add-heading">Just added</h2>
              <ul className="just-added">
                {justAdded.map((r) => (
                  <li key={r.id}>
                    <button type="button" onClick={() => setOverlay({ kind: "recipe", recipeId: r.id })}>{r.title}</button>
                    {r.incomplete && <span className="badge incomplete">Incomplete</span>}
                  </li>
                ))}
              </ul>
            </>
          )}

          {(loadFailed || !!drafts?.length) && (
            <h2 className="add-heading" ref={heading} tabIndex={-1}>Not saved yet{drafts?.length ? ` (${drafts.length})` : ""}</h2>
          )}
          {/* Drafts already on the page stay there if a refresh fails, along with any edits. */}
          {loadFailed && (
            <div className="empty" role="alert">
              <p>{drafts?.length ? "The list didn't refresh, so your newest drafts may be missing." : "Your drafts didn't load."}</p>
              <button className="btn" onClick={() => void loadDrafts()}>Try again</button>
            </div>
          )}
          {!!drafts?.length && (
            <>
              <p className="muted-note">
                {named < drafts.length ? "A recipe needs a name before it can be saved, and we never make one up." : "These are ready to save."}
              </p>
              {named > 1 && (
                <button className="btn primary save-all" disabled={savingAll} onClick={() => void saveAll()}>
                  {savingAll ? "Saving…" : `Save ${named === drafts.length ? "all " + named : named + " with a name"}`}
                </button>
              )}
              <p className="form-error" role="alert">{saveError ?? ""}</p>
            <ul className="drafts">
              {drafts.map((d) => (
                <li key={d.id}>
                  <DraftEditor draft={d} onGone={() => gone(d.id)} />
                </li>
              ))}
            </ul>
            </>
          )}
        </>
      )}
    </section>
  );
}

const DAILY_LIMIT = "You've added 300 recipes in a day, which is the limit. Save the rest tomorrow.";

const MAX_FILE = 4 * 1024 * 1024;

/**
 * Photos are made smaller in the browser before they're sent: at most 2000 pixels on the long side,
 * saved as JPEG. That keeps them well under the 4 MB limit and leaves out the photo's location and
 * camera details. Formats the browser can't open (HEIC on some browsers) and PDFs go as they are.
 */
async function prepareFile(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/") || /hei[cf]/i.test(file.type)) return file;
  try {
    const img = await createImageBitmap(file);
    const scale = Math.min(1, 2000 / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    // JPEG has no see-through parts: without a white background they'd turn black and hide the text.
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    img.close();
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", 0.85));
    return blob && blob.size < file.size ? blob : file;
  } catch {
    return file;
  }
}

function fmtSize(bytes: number): string {
  return bytes < 1024 * 1024 ? Math.max(1, Math.round(bytes / 1024)) + " KB" : (bytes / 1024 / 1024).toFixed(1) + " MB";
}

/** What to give Muse, Meta's AI, to get recipes out of saved Instagram posts. */
function musePrompt(collection: string): string {
  const name = collection.trim() || "COLLECTION NAME";
  return `Go through the 10 most recent posts in my Instagram saved collection called "${name}". For each post that has a recipe (in the caption, on screen, or spoken in the video), give me the recipe exactly as the creator gave it. Don't add, guess, convert, round or fix anything. If an amount, step, time or serving size isn't given, leave it as "".

Reply with only this JSON and nothing else:
{
  "format": "family-kitchen-import-v1",
  "recipes": [
    {
      "post_url": "the post's link",
      "creator": "the account's @handle",
      "source_text": "every word of the recipe, word for word, as the creator wrote or said it",
      "title": "",
      "servings": "",
      "total_time": "",
      "cuisine": "",
      "ingredients": [{ "amount": "", "name": "" }],
      "steps": [""]
    }
  ]
}`;
}

function isYouTubeLink(link: string): boolean {
  const l = link.trim();
  const u = /^https?:\/\//i.test(l) ? l : "https://" + l;
  return URL.canParse(u) && isYouTube(new URL(u).hostname);
}

function AddForms({ left, daily, familyId, familyName, onDone }: {
  left: number | null;
  daily: number;
  familyId: string | null;
  familyName: string;
  onDone: (left: number | null, saved?: SaveResult) => Promise<void>;
}) {
  const { toast } = useApp();
  const [mode, setMode] = useState<"text" | "link" | "file" | "muse">("text");
  const [collection, setCollection] = useState("");
  const [museReply, setMuseReply] = useState("");
  const [copied, setCopied] = useState(false);
  const [text, setText] = useState("");
  const [link, setLink] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement | null>(null);
  const id = useId();

  async function send(body: BodyInit, headers?: Record<string, string>): Promise<boolean> {
    const res = await fetch("/api/import", { method: "POST", headers: { ...headers, ...(familyId ? { "x-family": familyId } : {}) }, body });
    const out = (await res.json().catch(() => ({}))) as Partial<SaveResult> & {
      error?: string; left?: number; noAi?: boolean; muse?: boolean; skipped?: number; empty?: number;
    };
    if (!res.ok) {
      setError(out.error ?? "That didn't work. Try again in a moment.");
      if (typeof out.left === "number") void onDone(out.left);
      return false;
    }
    const result: SaveResult = { recipes: out.recipes ?? [], saved: out.saved ?? 0, waiting: out.waiting ?? 0, why: out.why ?? null };
    await onDone(typeof out.left === "number" ? out.left : null, result);
    toast(
      [
        result.saved ? `Saved ${result.saved === 1 ? "a recipe" : result.saved + " recipes"} to ${familyName}.` : "",
        result.waiting
          ? result.why === "daily_limit" ? DAILY_LIMIT
            : result.why === "failed" ? "Saving didn't work just now, so it's waiting below."
            : result.waiting === 1 ? "1 needs a name. It's waiting below." : `${result.waiting} need a name. They're waiting below.`
          : "",
        out.skipped ? (out.skipped === 1 ? "Skipped 1 you'd already added." : `Skipped ${out.skipped} you'd already added.`) : "",
        out.empty ? (out.empty === 1 ? "1 post had no recipe." : `${out.empty} posts had no recipe.`) : "",
        out.noAi && !out.muse ? "That one didn't use an import." : "",
      ].filter(Boolean).join(" "),
    );
    return true;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === "text") {
        if (await send(JSON.stringify({ text }), { "Content-Type": "application/json" })) setText("");
      } else if (mode === "muse") {
        if (await send(JSON.stringify({ muse: museReply }), { "Content-Type": "application/json" })) setMuseReply("");
      } else if (mode === "link") {
        if (await send(JSON.stringify({ url: link }), { "Content-Type": "application/json" })) setLink("");
      } else if (file) {
        const blob = await prepareFile(file);
        if (blob.size > MAX_FILE) {
          setError(`That file is ${fmtSize(blob.size)}. Files can be up to 4 MB.` + (file.type === "application/pdf" ? " Save just the recipe's pages and try again." : ""));
          return;
        }
        const form = new FormData();
        form.append("file", blob, file.name);
        if (await send(form)) {
          setFile(null);
          if (fileInput.current) fileInput.current.value = "";
        }
      }
    } catch {
      setError("We couldn't reach the site. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  const out = left === 0;
  const ready =
    mode === "text" ? text.trim().length >= 20
    : mode === "link" ? /\S+\.\S+/.test(link.trim())
    : mode === "muse" ? museReply.includes("{")
    : !!file;
  // A link may not need an import (most recipe sites publish the recipe as data), and Muse replies
  // never do, so those are never blocked here.
  const youTube = mode === "link" && isYouTubeLink(link);
  const blocked = out && (mode !== "link" || youTube) && mode !== "muse";

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(musePrompt(collection));
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setError("Your browser didn't let us copy. Select the prompt and copy it yourself.");
    }
  }
  const pick = (m: typeof mode) => () => {
    setMode(m);
    setError(null);
  };
  return (
    <form className="paste-form" onSubmit={submit}>
      <div className="chips mode-pick" role="group" aria-label="Add from">
        <button type="button" className="chip" aria-pressed={mode === "text"} onClick={pick("text")}>
          Paste text
        </button>
        <button type="button" className="chip" aria-pressed={mode === "link"} onClick={pick("link")}>
          Website or YouTube link
        </button>
        <button type="button" className="chip" aria-pressed={mode === "file"} onClick={pick("file")}>
          Photo or PDF
        </button>
        <button type="button" className="chip" aria-pressed={mode === "muse"} onClick={pick("muse")}>
          Instagram, with Muse
        </button>
      </div>

      {mode === "text" ? (
        <>
          <label className="field" htmlFor={id}>
            Paste a recipe
            <span className="hint">From a message, an email, a note or a web page. Up to 5 recipes at once.</span>
          </label>
          <textarea
            id={id}
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={9}
            maxLength={20000}
            placeholder={"For example:\n\nLemon rice\nServes 2\n1 cup rice\nJuice of 1 lemon\n…"}
            aria-describedby={id + "-left"}
          />
        </>
      ) : mode === "muse" ? (
        <>
          <p className="muse-intro">
            Instagram posts can&apos;t be read from a link, but Muse, Meta&apos;s AI, can read your saved posts for you.{" "}
            <Link href="/connect">Connect Muse once</Link> and it sends recipes here itself, or copy and paste each time:
          </p>
          <ol className="muse-steps">
            <li>
              <label className="field" htmlFor={id + "-c"}>
                The name of your saved collection
                <span className="hint">As it appears under Saved on Instagram. Muse reads its 10 most recent posts.</span>
              </label>
              <input id={id + "-c"} className="link-input" value={collection} onChange={(e) => setCollection(e.target.value)} maxLength={80} placeholder="For example: Dinner ideas" />
            </li>
            <li>
              <span className="field">Copy this prompt and send it to Muse</span>
              <textarea className="muse-prompt" readOnly rows={5} value={musePrompt(collection)} aria-label="Prompt for Muse" onFocus={(e) => e.currentTarget.select()} />
              <button type="button" className="btn" onClick={copyPrompt}>{copied ? "Copied" : "Copy prompt"}</button>
            </li>
            <li>
              <label className="field" htmlFor={id + "-m"}>
                Paste Muse&apos;s whole reply here
                <span className="hint">
                  We check the ingredients against the creator&apos;s words. Muse writes the steps in its own words, so each
                  recipe says so. Posts you&apos;ve already added are skipped.
                </span>
              </label>
              <textarea
                id={id + "-m"}
                value={museReply}
                onChange={(e) => setMuseReply(e.target.value)}
                rows={7}
                maxLength={200000}
                spellCheck={false}
                placeholder={'{ "format": "family-kitchen-import-v1", … }'}
                aria-describedby={id + "-left"}
              />
            </li>
          </ol>
        </>
      ) : mode === "link" ? (
        <>
          <label className="field" htmlFor={id + "-l"}>
            Link to a recipe page or video
            <span className="hint">
              A recipe on a food blog or cooking site, or a public YouTube video up to {MAX_VIDEO_MINUTES} minutes long. Most sites
              don&apos;t use up an import. A video uses one.
            </span>
          </label>
          <input
            key="link"
            id={id + "-l"}
            className="link-input"
            type="text"
            inputMode="url"
            spellCheck={false}
            autoComplete="off"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            maxLength={2000}
            placeholder="https://"
            aria-describedby={id + "-left"}
          />
        </>
      ) : (
        <>
          <label className="field" htmlFor={id + "-f"}>
            Choose a photo, screenshot or PDF
            <span className="hint">
              A cookbook page, a handwritten card or a screenshot. Photos and PDFs up to 4 MB, PDFs up to 10 pages. We read it
              and don&apos;t keep it.
            </span>
          </label>
          <input
            key="file"
            ref={fileInput}
            id={id + "-f"}
            className="file-pick"
            type="file"
            accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif,application/pdf"
            onChange={(e) => { setFile(e.target.files?.[0] ?? null); setError(null); }}
            aria-describedby={id + "-left"}
          />
          {file && <p className="muted-note">{file.name} · {fmtSize(file.size)}</p>}
        </>
      )}

      <div className="paste-actions">
        <button className="btn primary" disabled={busy || blocked || !ready}>
          {busy
            ? mode === "file" ? "Reading the file…" : mode === "link" ? (youTube ? "Reading the video…" : "Reading the page…") : mode === "muse" ? "Adding the recipes…" : "Reading the recipe…"
            : mode === "file" ? "Read file" : mode === "link" ? (youTube ? "Read video" : "Read page") : mode === "muse" ? "Add recipes" : "Read recipe"}
        </button>
        <p className="muted-note" id={id + "-left"}>
          {mode === "muse" ? "Doesn't use up an import"
            : left === null ? `${daily} a day`
            : !out ? `${left} of ${daily} left today`
            : mode === "link" ? (youTube ? "No imports left today. They reset at midnight Pacific time." : "No imports left today, but most recipe sites don't need one.")
            : "No imports left today. They reset at midnight Pacific time. Most website links and Instagram recipes still work."}
        </p>
      </div>
      {mode !== "muse" && (
        <p className="muted-note reader-note">
          Google&apos;s Gemini reads what you add, so add recipes only, nothing private.{" "}
          <Link href="/privacy">How it&apos;s handled</Link>
        </p>
      )}
      {busy && mode === "file" && <p className="muted-note" role="status">Photos and PDFs can take up to half a minute.</p>}
      {busy && youTube && <p className="muted-note" role="status">Videos can take up to a minute.</p>}
      <p className="form-error" role="alert">{error ?? ""}</p>
    </form>
  );
}

const SOURCE_WORDS: Record<string, string> = { "Pasted text": "pasted text", Photo: "a photo", PDF: "a PDF" };

const SAVE_ERRORS: Record<string, string> = {
  needs_title: NEEDS_NAME,
  not_in_family: "You're no longer in that family. Pick another one.",
  draft_not_found: "This draft has already been saved or discarded.",
};

function DraftEditor({ draft, onGone }: { draft: DraftRow; onGone: () => void }) {
  const { families, activeFamily, familyRecipes, reload, toast, setActiveFamilyId } = useApp();
  const uid = useId();
  const form = useRecipeForm({
    title: draft.title ?? "",
    servings: draft.servings,
    minutes: draft.minutes,
    cuisine: draft.cuisine ?? "",
    collection: draft.collection ?? "",
    mealType: draft.meal_type,
    ingredients: draft.ingredients ?? [],
    steps: draft.steps ?? [],
    incomplete: draft.incomplete,
    missingNote: draft.missing_note,
  });
  const { fields } = form;
  const [familyId, setFamilyId] = useState(activeFamily?.id ?? families[0]?.id ?? "");
  const [busy, setBusy] = useState<"save" | "discard" | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Edits are kept on the draft shortly after typing stops, so leaving the page doesn't lose them.
  const snapshot = JSON.stringify(fields);
  const kept = useRef(snapshot);
  const keeping = useRef<Promise<void>>(Promise.resolve());
  const [keepNote, setKeepNote] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (snapshot === kept.current || busy) return;
    const timer = setTimeout(() => {
      // One at a time, so an older edit can never land after a newer one.
      keeping.current = keeping.current.then(async () => {
        const { error: err } = await createClient().from("recipe_drafts").update(JSON.parse(snapshot)).eq("id", draft.id);
        if (!err) kept.current = snapshot;
        else setTimeout(() => setRetry((n) => n + 1), 5000);
        setKeepNote(err ? "Your edits aren't kept yet. Check your connection before you leave this page." : "Your edits are kept in this draft.");
      });
    }, 700);
    return () => clearTimeout(timer);
  }, [snapshot, busy, draft.id, retry]);

  async function save() {
    const problem = form.check();
    if (problem) {
      setError(problem);
      return;
    }
    if (!familyId) return;
    setBusy("save");
    setError(null);
    await keeping.current;
    const supabase = createClient();
    const upd = await supabase.from("recipe_drafts").update(fields).eq("id", draft.id);
    const saved = upd.error ? upd : await supabase.rpc("save_draft", { draft_id: draft.id, fid: familyId });
    if (saved.error) {
      setBusy(null);
      const code = Object.keys(SAVE_ERRORS).find((k) => saved.error!.message.includes(k));
      setError(code ? SAVE_ERRORS[code] : "That didn't save. Check your connection and try again.");
      return;
    }
    const fam = families.find((f) => f.id === familyId);
    setActiveFamilyId(familyId);
    await reload();
    toast(`Saved to ${fam?.name ?? "your family"}'s recipes.`);
    onGone();
  }

  async function discard() {
    setBusy("discard");
    const { error: err } = await createClient().from("recipe_drafts").delete().eq("id", draft.id);
    if (err) {
      setBusy(null);
      setError("That didn't discard. Check your connection and try again.");
      return;
    }
    toast("Draft discarded.");
    onGone();
  }

  return (
    <article className="draft" aria-labelledby={uid + "-t"}>
      <header className="draft-head">
        <div>
          <h3 id={uid + "-t"}>{fields.title ?? "Untitled recipe"}</h3>
          <p className="muted-note">
            From{" "}
            {draft.source_url ? (
              <a href={draft.source_url} target="_blank" rel="noopener noreferrer">{draft.source_label ?? "the original"}</a>
            ) : (
              SOURCE_WORDS[draft.source_label ?? ""] ?? draft.source_label ?? "an import"
            )}
          </p>
        </div>
        {fields.incomplete && <span className="badge incomplete">Incomplete</span>}
      </header>
      {draft.description && <p className="draft-source-note">{draft.description}</p>}
      {fields.missing_note && <p className="draft-note">{fields.missing_note} Fill in what you know, or save it as it is.</p>}

      <RecipeFields form={form} collections={collectionsOf(familyRecipes)} nameMissing={!!error && !fields.title} />

      <div className="draft-save">
        {families.length > 1 && (
          <label className="field">
            Save to
            <select value={familyId} onChange={(e) => setFamilyId(e.target.value)}>
              {families.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
          </label>
        )}
        <div className="draft-buttons">
          <button className="btn primary" onClick={() => void save()} disabled={!!busy}>
            {busy === "save" ? "Saving…" : families.length > 1 ? "Save recipe" : `Save to ${families[0]?.name ?? "your family"}`}
          </button>
          {confirmDiscard ? (
            <>
              <button className="btn danger" onClick={() => void discard()} disabled={!!busy}>
                {busy === "discard" ? "Discarding…" : "Yes, discard it"}
              </button>
              <button className="btn" autoFocus onClick={() => setConfirmDiscard(false)} disabled={!!busy}>Keep it</button>
            </>
          ) : (
            <button className="btn" onClick={() => setConfirmDiscard(true)} disabled={!!busy}>Discard</button>
          )}
        </div>
        <p className="form-error" role="alert">{error ?? ""}</p>
        <p className="muted-note keep-note" role="status">{keepNote}</p>
      </div>
    </article>
  );
}
