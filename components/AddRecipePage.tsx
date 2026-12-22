"use client";

// Add a recipe: paste text, a link, a photo or PDF, or Muse's reply for Instagram posts, and it's
// turned into drafts. Each draft is checked
// and edited here, then saved into one of the person's families. Anything the source didn't say
// stays empty and is listed in the draft's "Incomplete" note.
import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { collectionsOf, SLOTS } from "@/lib/data";
import { asFraction } from "@/lib/grocery";
import { missingFrom, splitAmount, type DraftIngredient } from "@/lib/importCheck";
import { createClient } from "@/lib/supabase/client";
import type { Category, SlotKey } from "@/lib/types";
import { useApp } from "./AppState";
import { Gate } from "./Gate";

const AISLES: Category[] = ["Produce", "Protein", "Dairy", "Bakery", "Pantry"];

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
  const { me, families } = useApp();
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

  return (
    <section className="page add-page">
      <h1 className="page-title">Add a recipe</h1>
      <p className="lede">
        Paste a recipe, or add a link or a photo, and we&apos;ll lay it out for you to check. We only copy what&apos;s written: anything the recipe
        doesn&apos;t say is left empty and marked, never guessed.
      </p>

      {!families.length ? (
        <div className="empty">
          <p>Recipes are saved into a family&apos;s book, so start or join a family first.</p>
          <Link className="btn primary" href="/families">Start or join a family</Link>
        </div>
      ) : (
        <>
          <AddForms left={left} daily={daily} onDone={(n) => { if (n !== null) setLeft(n); void loadDrafts(); }} />

          <h2 className="add-heading" ref={heading} tabIndex={-1}>To review{drafts?.length ? ` (${drafts.length})` : ""}</h2>
          {/* Drafts already on the page stay there if a refresh fails, along with any edits. */}
          {loadFailed && (
            <div className="empty" role="alert">
              <p>{drafts?.length ? "The list didn't refresh, so your newest drafts may be missing." : "Your drafts didn't load."}</p>
              <button className="btn" onClick={() => void loadDrafts()}>Try again</button>
            </div>
          )}
          {loadFailed && !drafts?.length ? null : drafts === null ? (
            <p className="muted-note" role="status">Loading your drafts…</p>
          ) : !drafts.length ? (
            <div className="empty">
              <p>Nothing to review. Recipes you add show up here first, so you can check them before they&apos;re saved.</p>
            </div>
          ) : (
            <ul className="drafts">
              {drafts.map((d) => (
                <li key={d.id}>
                  <DraftEditor draft={d} onGone={() => gone(d.id)} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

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

function AddForms({ left, daily, onDone }: { left: number | null; daily: number; onDone: (left: number | null) => void }) {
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

  async function send(body: BodyInit, headers?: HeadersInit): Promise<boolean> {
    const res = await fetch("/api/import", { method: "POST", headers, body });
    const out = (await res.json().catch(() => ({}))) as {
      error?: string; added?: number; left?: number; noAi?: boolean; muse?: boolean; skipped?: number; empty?: number;
    };
    if (!res.ok) {
      setError(out.error ?? "That didn't work. Try again in a moment.");
      if (typeof out.left === "number") onDone(out.left);
      return false;
    }
    if (out.muse) {
      const extra = [
        out.skipped ? (out.skipped === 1 ? "Skipped 1 you'd already added." : `Skipped ${out.skipped} you'd already added.`) : "",
        out.empty ? (out.empty === 1 ? "1 post had no recipe." : `${out.empty} posts had no recipe.`) : "",
      ].filter(Boolean);
      toast([out.added === 1 ? "Added 1 recipe from Muse. Check it below." : `Added ${out.added} recipes from Muse. Check them below.`, ...extra].join(" "));
      onDone(null);
      return true;
    }
    toast(
      (out.added === 1 ? "Found a recipe. Check it below." : `Found ${out.added} recipes. Check them below.`) +
        (out.noAi ? " That one didn't use an import." : ""),
    );
    onDone(typeof out.left === "number" ? out.left : null);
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
  const blocked = out && mode !== "link" && mode !== "muse";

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
          Website link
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
            Instagram posts can&apos;t be read from a link, but Muse, Meta&apos;s AI, can read your saved posts for you.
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
            Link to a recipe page
            <span className="hint">A recipe on a food blog or cooking site. Most don&apos;t use up an import.</span>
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
            ? mode === "file" ? "Reading the file…" : mode === "link" ? "Reading the page…" : mode === "muse" ? "Adding the recipes…" : "Reading the recipe…"
            : mode === "file" ? "Read file" : mode === "link" ? "Read page" : mode === "muse" ? "Add recipes" : "Read recipe"}
        </button>
        <p className="muted-note" id={id + "-left"}>
          {mode === "muse" ? "Doesn't use up an import"
            : left === null ? `${daily} a day`
            : !out ? `${left} of ${daily} left today`
            : mode === "link" ? "No imports left today, but most recipe sites don't need one."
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
      <p className="form-error" role="alert">{error ?? ""}</p>
    </form>
  );
}

type IngRow = { key: number; name: string; amount: string; category: Category; missing: boolean };

let nextKey = 1;

/** The amount exactly as stored, so saving without edits never changes it: "1/4", never "0.3". */
function exactQty(q: number): string {
  if (q === Math.round(q)) return String(q);
  return asFraction(q, 0.0015) ?? String(q);
}

function toRows(ings: DraftIngredient[]): IngRow[] {
  return ings.map((i) => ({
    key: nextKey++,
    name: i.name,
    amount: i.qty !== null ? exactQty(i.qty) + (i.unit ? " " + i.unit : "") : i.amountText ?? "",
    category: i.category,
    missing: !!i.missing,
  }));
}

function fromRows(rows: IngRow[]): DraftIngredient[] {
  return rows
    .filter((r) => r.name.trim())
    .map((r) => {
      const amount = r.amount.trim();
      const split = amount ? splitAmount(amount) : { qty: null, unit: "", amountText: "" };
      // Still missing only if the source left it out and nobody has filled it in.
      return { name: r.name.trim().slice(0, 80), category: r.category, ...split, ...(r.missing && !amount ? { missing: true } : {}) };
    });
}

function numOrNull(s: string, max: number): number | null {
  const n = Number(s);
  return s.trim() && Number.isInteger(n) && n >= 1 && n <= max ? n : null;
}

const SOURCE_WORDS: Record<string, string> = { "Pasted text": "pasted text", Photo: "a photo", PDF: "a PDF" };

const SAVE_ERRORS: Record<string, string> = {
  needs_title: "Give the recipe a name first.",
  not_in_family: "You're no longer in that family. Pick another one.",
  draft_not_found: "This draft has already been saved or discarded.",
};

function DraftEditor({ draft, onGone }: { draft: DraftRow; onGone: () => void }) {
  const { families, activeFamily, familyRecipes, reload, toast, setActiveFamilyId } = useApp();
  const uid = useId();
  const [title, setTitle] = useState(draft.title ?? "");
  const [servings, setServings] = useState(draft.servings?.toString() ?? "");
  const [minutes, setMinutes] = useState(draft.minutes?.toString() ?? "");
  const [cuisine, setCuisine] = useState(draft.cuisine ?? "");
  const [collection, setCollection] = useState(draft.collection ?? "");
  const [mealType, setMealType] = useState<SlotKey | "">(draft.meal_type ?? "");
  const [rows, setRows] = useState<IngRow[]>(() => toRows(draft.ingredients ?? []));
  const [steps, setSteps] = useState<string[]>(draft.steps ?? []);
  const [familyId, setFamilyId] = useState(activeFamily?.id ?? families[0]?.id ?? "");
  const [busy, setBusy] = useState<"save" | "discard" | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nameInput = useRef<HTMLInputElement | null>(null);

  // The note updates as the recipe is filled in, and is saved with it.
  const ingredients = fromRows(rows);
  const cleanSteps = steps.map((s) => s.trim()).filter(Boolean);
  const sv = numOrNull(servings, 50);
  const mins = numOrNull(minutes, 1440);
  // Keep what the check noticed about servings ("it gives a range", "it says Makes 8 pancakes").
  const hint = {
    servingsRange: !!draft.missing_note?.includes("it gives a range"),
    yieldText: draft.missing_note?.match(/number of servings \(it says "(.*?)"\)/)?.[1],
  };
  const status = missingFrom({ title: title.trim() || null, servings: sv, minutes: mins, ingredients, steps: cleanSteps }, hint);

  const servingsBad = servings.trim() !== "" && sv === null;
  const minutesBad = minutes.trim() !== "" && mins === null;

  const fields = {
    title: title.trim().slice(0, 140) || null,
    servings: sv,
    minutes: mins,
    cuisine: cuisine.trim().slice(0, 40) || null,
    collection: collection.trim().slice(0, 60) || null,
    meal_type: mealType || null,
    ingredients,
    steps: cleanSteps,
    incomplete: status.incomplete,
    missing_note: status.missingNote,
  };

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
    if (!title.trim()) {
      nameInput.current?.focus();
      setError(SAVE_ERRORS.needs_title);
      return;
    }
    if (servingsBad || minutesBad) {
      setError(servingsBad ? "Servings should be a whole number from 1 to 50." : "Time should be in whole minutes, up to 1440.");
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

  function setRow(key: number, patch: Partial<IngRow>) {
    setRows((cur) => cur.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  const collections = collectionsOf(familyRecipes);

  return (
    <article className="draft" aria-labelledby={uid + "-t"}>
      <header className="draft-head">
        <div>
          <h3 id={uid + "-t"}>{title.trim() || "Untitled recipe"}</h3>
          <p className="muted-note">
            From{" "}
            {draft.source_url ? (
              <a href={draft.source_url} target="_blank" rel="noopener noreferrer">{draft.source_label ?? "the original"}</a>
            ) : (
              SOURCE_WORDS[draft.source_label ?? ""] ?? draft.source_label ?? "an import"
            )}
          </p>
        </div>
        {status.incomplete && <span className="badge incomplete">Incomplete</span>}
      </header>
      {draft.description && <p className="draft-source-note">{draft.description}</p>}
      {status.missingNote && <p className="draft-note">{status.missingNote} Fill in what you know, or save it as it is.</p>}

      <div className="draft-grid">
        <label className="field wide">
          Name
          <input ref={nameInput} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={140} aria-invalid={!!error && !title.trim()} />
        </label>
        <label className="field">
          Serves
          <input inputMode="numeric" value={servings} onChange={(e) => setServings(e.target.value)} aria-invalid={servingsBad} />
        </label>
        <label className="field">
          Minutes
          <input inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value)} aria-invalid={minutesBad} />
        </label>
        <label className="field">
          Cuisine
          <input value={cuisine} onChange={(e) => setCuisine(e.target.value)} maxLength={40} />
        </label>
        <label className="field">
          Collection
          <input value={collection} onChange={(e) => setCollection(e.target.value)} maxLength={60} list={uid + "-c"} placeholder="e.g. Dinners" />
          <datalist id={uid + "-c"}>
            {collections.map((c) => <option key={c} value={c} />)}
          </datalist>
        </label>
        <label className="field">
          Meal
          <select value={mealType} onChange={(e) => setMealType(e.target.value as SlotKey | "")}>
            <option value="">Not set</option>
            {SLOTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
        </label>
      </div>

      <fieldset className="draft-section">
        <legend>Ingredients</legend>
        <ul className="ing-rows">
          {rows.map((r, i) => (
            <li key={r.key} className="ing-row">
              <label className="field">
                <span className="sr-only">Amount for ingredient {i + 1}</span>
                <input
                  value={r.amount}
                  onChange={(e) => setRow(r.key, { amount: e.target.value })}
                  maxLength={80}
                  placeholder={r.missing ? "Not given" : "Amount"}
                  className={r.missing && !r.amount.trim() ? "is-missing" : undefined}
                />
              </label>
              <label className="field">
                <span className="sr-only">Ingredient {i + 1}</span>
                <input value={r.name} onChange={(e) => setRow(r.key, { name: e.target.value })} placeholder="Ingredient" maxLength={80} />
              </label>
              <label className="field">
                <span className="sr-only">Aisle for ingredient {i + 1}</span>
                <select value={r.category} onChange={(e) => setRow(r.key, { category: e.target.value as Category })}>
                  {AISLES.map((a) => <option key={a}>{a}</option>)}
                </select>
              </label>
              <button type="button" className="icon-btn" aria-label={`Remove ${r.name || "ingredient " + (i + 1)}`} onClick={() => setRows((cur) => cur.filter((x) => x.key !== r.key))}>
                ×
              </button>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="btn small"
          disabled={rows.length >= 100}
          onClick={() => setRows((cur) => [...cur, { key: nextKey++, name: "", amount: "", category: "Pantry", missing: false }])}
        >
          Add an ingredient
        </button>
      </fieldset>

      <fieldset className="draft-section">
        <legend>Steps</legend>
        <ol className="step-rows">
          {steps.map((s, i) => (
            <li key={i} className="step-row">
              <label className="field">
                <span className="sr-only">Step {i + 1}</span>
                <textarea value={s} rows={2} maxLength={2000} onChange={(e) => setSteps((cur) => cur.map((x, j) => (j === i ? e.target.value : x)))} />
              </label>
              <button type="button" className="icon-btn" aria-label={`Remove step ${i + 1}`} onClick={() => setSteps((cur) => cur.filter((_, j) => j !== i))}>
                ×
              </button>
            </li>
          ))}
        </ol>
        <button type="button" className="btn small" disabled={steps.length >= 60} onClick={() => setSteps((cur) => [...cur, ""])}>
          Add a step
        </button>
      </fieldset>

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
