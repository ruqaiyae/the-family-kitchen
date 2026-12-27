"use client";

// The three pop-ups from the original site (recipe, meal picker, replace confirmation) and the toast.
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { defaultSlotFor, SLOT_LABEL, slotRecipes } from "@/lib/data";
import { DOW_NAMES, fmtDayLabel, isoOf, MONTH_NAMES, parseIso } from "@/lib/dates";
import { fmtQty } from "@/lib/grocery";
import { deleteRecipe, KitchenError } from "@/lib/kitchen";
import type { Recipe } from "@/lib/types";
import { useApp } from "./AppState";
import { Comments } from "./Comments";
import { CookedBy } from "./CookedBy";
import { CookedForm } from "./CookedForm";
import { EditRecipe } from "./EditRecipe";
import { Photo } from "./Photo";

// Loaded when a recipe opens, so the food list doesn't slow down the other pages.
const NutritionNote = ({ text }: { text: string }) => (
  <section className="nutrition">
    <h3>Nutrition</h3>
    <p className="muted-note" role="status">{text}</p>
  </section>
);
const NutritionFailed = () => <NutritionNote text="The nutrition estimate didn't load. Check your connection and refresh the page." />;
const Nutrition = dynamic<{ recipe: Recipe }>(
  () =>
    import("./Nutrition")
      .then((m) => m.Nutrition)
      .catch(() => NutritionFailed),
  { loading: () => <NutritionNote text="Working it out…" /> },
);

export function Overlays() {
  const { overlay, closeOverlays, recipeById } = useApp();

  // Escape closes any open pop-up. (The edit one handles Escape itself, to ask about unsaved changes.)
  const editing = overlay?.kind === "edit";
  useEffect(() => {
    if (editing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeOverlays();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [closeOverlays, editing]);

  // While a pop-up is open, the page behind it does not scroll. When the last pop-up closes,
  // keyboard focus goes back to the button that opened it, so keyboard users don't lose their place.
  const isOpen = overlay !== null;
  const opener = useRef<HTMLElement | null>(null);
  // Remember the last button clicked outside any pop-up (Enter and Space on a button count as
  // clicks too). Reading the focused element when the pop-up opens is too late: the pop-up's
  // close button has already taken focus by then.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const t = (e.target as HTMLElement).closest<HTMLElement>("button, a");
      if (t && !t.closest(".overlay")) opener.current = t;
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
  useEffect(() => {
    if (!isOpen) return;
    document.body.classList.add("no-scroll");
    return () => {
      document.body.classList.remove("no-scroll");
      const el = opener.current;
      if (el && document.contains(el)) return el.focus();
      // The button went with a deleted recipe: start again from the top of the page.
      const title = document.querySelector<HTMLElement>("h1");
      if (title) {
        title.tabIndex = -1;
        title.focus({ preventScroll: true });
      }
    };
  }, [isOpen]);

  if (!overlay) return null;
  if (overlay.kind === "recipe") return <RecipeModal key={overlay.recipeId} recipeId={overlay.recipeId} />;
  if (overlay.kind === "slotPicker") return <SlotPicker iso={overlay.iso} slot={overlay.slot} />;
  if (overlay.kind === "dayPicker") return <DayPicker recipeId={overlay.recipeId} servings={overlay.servings} />;
  if (overlay.kind === "edit") {
    const r = recipeById(overlay.recipeId);
    return r ? (
      <Backdrop labelledBy="editTitle" stay>
        <EditRecipe key={r.id} recipe={r} />
      </Backdrop>
    ) : null;
  }
  if (overlay.kind === "delete") {
    const r = recipeById(overlay.recipeId);
    return r ? <ConfirmDelete key={r.id} recipe={r} /> : null;
  }
  if (overlay.kind === "cooked") {
    const r = recipeById(overlay.recipeId);
    return r ? <Cooked key={r.id} recipe={r} dishId={overlay.dishId} /> : null;
  }
  return <ConfirmReplace />;
}

/** A tap outside doesn't close this one, so a chosen photo isn't lost by accident. */
function Cooked({ recipe, dishId }: { recipe: Recipe; dishId?: string }) {
  return (
    <Backdrop labelledBy="cookedTitle" stay>
      <CookedForm recipe={recipe} dishId={dishId} />
    </Backdrop>
  );
}

const FOCUSABLE = 'button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

/** Dark backdrop; clicking it (but not the sheet inside) closes the pop-up, unless it should `stay`.
 *  The Tab key cycles through the pop-up's buttons instead of escaping to the page behind. */
function Backdrop({ labelledBy, stay, children }: { labelledBy: string; stay?: boolean; children: React.ReactNode }) {
  const { closeOverlays } = useApp();
  return (
    <div
      className="overlay open"
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelledBy}
      onClick={(e) => {
        if (e.target === e.currentTarget && !stay) closeOverlays();
      }}
      onKeyDown={(e) => {
        if (e.key !== "Tab") return;
        const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE));
        if (!items.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }}
    >
      {children}
    </div>
  );
}

function CloseX() {
  const { closeOverlays } = useApp();
  return (
    <button className="close-x" aria-label="Close" onClick={closeOverlays} autoFocus>
      ✕
    </button>
  );
}

function RecipeModal({ recipeId }: { recipeId: string }) {
  const { me, families, setOverlay, recipeById } = useApp();
  const r = recipeById(recipeId);
  const [servings, setServings] = useState(r?.servings ?? 4);
  if (!r) return null;
  const scale = r.servings ? servings / r.servings : 1;

  return (
    <Backdrop labelledBy="modalTitle">
      <div className="sheet recipe" id="recipeSheet">
        <CloseX />
        <div className="r-top">
          {r.img && (
            <div className="r-photo">
              <Photo src={r.img} alt={r.alt || r.title} fill sizes="(max-width: 760px) 100vw, 520px" />
              {r.coverBy && <span className="photo-by">Photo by {r.coverBy.id === me?.id ? "you" : r.coverBy.name}</span>}
            </div>
          )}
          <div className="r-info">
            <div className="tags">
              {r.collection && <span className="tag coll">{r.collection}</span>}
              {r.cuisine && <span className="tag">{r.cuisine}</span>}
              {r.healthy && <span className="tag">Healthy</span>}
            </div>
            <h2 id="modalTitle">{r.title}</h2>
            {r.description && <p>{r.description}</p>}
            <div className="facts">
              <div><span>Time</span><b>{r.minutes ? r.minutes + " min" : "Not given"}</b></div>
              <div><span>Base recipe serves</span><b>{r.servings ?? "Not given"}</b></div>
              <div>
                <span>Source</span>
                <b>
                  {r.sourceUrl ? (
                    <a href={r.sourceUrl} target="_blank" rel="noopener noreferrer">{r.source || "Open the source"}</a>
                  ) : (
                    r.source || "Not given"
                  )}
                </b>
              </div>
            </div>
            {r.incomplete && (
              <div className="warn">
                <b>Incomplete.</b> {r.missingNote ?? "Some details weren't in the source, so they're left empty rather than guessed."}
              </div>
            )}
            <div className="draft-buttons">
              <button className="btn primary" onClick={() => setOverlay({ kind: "dayPicker", recipeId: r.id, servings: r.servings ? servings : undefined })}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <rect x="3" y="5" width="18" height="16" rx="3" />
                  <path d="M3 10h18M8 3v4M16 3v4" />
                </svg>
                Add to meal planner
              </button>
              {families.some((f) => f.id === r.familyId) && (
                <button className="btn" onClick={() => setOverlay({ kind: "cooked", recipeId: r.id })}>I made this</button>
              )}
              {!!me && r.createdBy === me.id && (
                <>
                  <button className="btn" onClick={() => setOverlay({ kind: "edit", recipeId: r.id })}>Edit recipe</button>
                  <button className="btn danger" onClick={() => setOverlay({ kind: "delete", recipeId: r.id })}>Delete recipe</button>
                </>
              )}
            </div>
          </div>
        </div>
        <div className="r-body">
          <div className="ingr">
            <div className="ingr-head">
              <h3>Ingredients</h3>
              <div className="stepper">
                <button aria-label="Fewer servings" disabled={!r.servings} onClick={() => servings > 1 && setServings(servings - 1)}>
                  −
                </button>
                <span aria-live="polite">{r.servings ? `Serves ${servings}` : "Servings not given"}</span>
                <button aria-label="More servings" disabled={!r.servings} onClick={() => servings < 12 && setServings(servings + 1)}>
                  +
                </button>
              </div>
            </div>
            <ul>
              {r.ingredients.map((i, idx) => (
                <li key={idx}>
                  <span>{i.name}</span>
                  <b>
                    {i.qty === null ? i.amountText : fmtQty(i.qty * scale)}
                    {i.qty !== null && i.unit ? " " + i.unit : ""}
                  </b>
                </li>
              ))}
            </ul>
          </div>
          <div className="method">
            <h3>Method</h3>
            <ol>
              {r.steps.map((st, idx) => (
                <li key={idx}>{st}</li>
              ))}
            </ol>
          </div>
        </div>
        <Nutrition recipe={r} />
        <CookedBy recipe={r} />
        <Comments recipe={r} />
      </div>
    </Backdrop>
  );
}

/** From the calendar: pick a recipe for one slot on one day. */
function SlotPicker({ iso, slot }: { iso: string; slot: "breakfast" | "main" | "salad" }) {
  const { plan, chooseMeal, recipeById, familyRecipes } = useApp();
  const existing = plan[iso]?.[slot];
  const list = slotRecipes(familyRecipes, slot);
  return (
    <Backdrop labelledBy="pickTitle">
      <div className="sheet">
        <CloseX />
        <h2 id="pickTitle">{SLOT_LABEL[slot] + ": " + fmtDayLabel(parseIso(iso))}</h2>
        <p className="sub">
          {existing
            ? "This slot already has “" + (recipeById(existing.recipe)?.title ?? "a meal") + "”. Picking a different recipe will ask before replacing it."
            : "Pick a recipe for the " + SLOT_LABEL[slot].toLowerCase() + " slot:"}
        </p>
        <div className="pick-list">
          {list.map((r) => (
            <button key={r.id} className="pick" onClick={() => chooseMeal(iso, slot, r.id, r.servings ?? 4)}>
              <span>
                <b>{r.title}</b>
                {r.incomplete && (
                  <>
                    {" "}
                    <span className="tag">Incomplete</span>
                  </>
                )}
                <br />
                <span>{[r.collection, r.cuisine].filter(Boolean).join(" · ")}</span>
              </span>
              <span>{r.minutes ? r.minutes + " min" : ""}</span>
            </button>
          ))}
          {!list.length && (
            <p style={{ color: "var(--muted)" }}>
              {"No " + SLOT_LABEL[slot].toLowerCase() + " recipes in this family's book yet."}
            </p>
          )}
        </div>
      </div>
    </Backdrop>
  );
}

/** From a recipe card or the recipe pop-up: choose a day in the month on show.
 *  The recipe lands in its natural slot (breakfast recipes in breakfast, and so on). */
function DayPicker({ recipeId, servings }: { recipeId: string; servings?: number }) {
  const { plan, chooseMeal, viewYear, viewMonth, recipeById } = useApp();
  const r0 = recipeById(recipeId);
  if (!r0) return null;
  const slot = defaultSlotFor(r0);
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  return (
    <Backdrop labelledBy="pickTitle">
      <div className="sheet">
        <CloseX />
        <h2 id="pickTitle">Which day?</h2>
        <p className="sub">
          {"Add “" + r0.title + "”" + (servings ? " (serves " + servings + ")" : "") + " as the " +
            SLOT_LABEL[slot].toLowerCase() + " in " + MONTH_NAMES[viewMonth] + " " + viewYear + ":"}
        </p>
        <div className="pick-list">
          {Array.from({ length: daysInMonth }, (_, i) => {
            const date = new Date(viewYear, viewMonth, i + 1);
            const iso = isoOf(date);
            const cur = plan[iso]?.[slot];
            return (
              <button key={iso} className="pick" onClick={() => chooseMeal(iso, slot, recipeId, servings || r0.servings || 4)}>
                <span>
                  <b>{DOW_NAMES[date.getDay()].slice(0, 3) + " " + (i + 1)}</b>
                </span>
                <span>{cur ? (recipeById(cur.recipe)?.title ?? "Planned") : SLOT_LABEL[slot] + " slot empty"}</span>
              </button>
            );
          })}
        </div>
      </div>
    </Backdrop>
  );
}

function ConfirmReplace() {
  const { overlay, plan, closeOverlays, confirmReplace, recipeById } = useApp();
  if (overlay?.kind !== "confirm") return null;
  const existing = plan[overlay.iso]?.[overlay.slot];
  return (
    <Backdrop labelledBy="confirmTitle">
      <div className="sheet" style={{ maxWidth: 440 }}>
        <h2 id="confirmTitle">Replace this meal?</h2>
        <p className="sub">
          {fmtDayLabel(parseIso(overlay.iso)) + " already has “" + (existing ? (recipeById(existing.recipe)?.title ?? "a meal") : "") +
            "” in the " + SLOT_LABEL[overlay.slot].toLowerCase() + " slot. Replace it with “" +
            (recipeById(overlay.recipe)?.title ?? "this recipe") + "”?"}
        </p>
        <div className="confirm-actions">
          <button className="btn" onClick={closeOverlays} autoFocus>
            Keep current meal
          </button>
          <button className="btn primary" onClick={confirmReplace}>
            Replace it
          </button>
        </div>
      </div>
    </Backdrop>
  );
}

/** Deleting can't be undone, so it always asks, and says what else goes with the recipe. */
function ConfirmDelete({ recipe: r }: { recipe: Recipe }) {
  const { plan, setOverlay, closeOverlays, reload, toast } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const planned = Object.values(plan).flatMap((day) => Object.values(day)).filter((m) => m?.recipe === r.id).length;

  async function remove() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await deleteRecipe(r.id);
    } catch (e) {
      setBusy(false);
      setError(
        e instanceof KitchenError && e.message === "gone"
          ? "This recipe can't be deleted. It may already be gone."
          : "That didn't delete. Check your connection and try again.",
      );
      return;
    }
    await reload();
    closeOverlays();
    toast(r.title + " deleted.");
  }

  return (
    <Backdrop labelledBy="deleteTitle" stay={busy}>
      <div className="sheet" style={{ maxWidth: 440 }}>
        <h2 id="deleteTitle">Delete this recipe?</h2>
        <p className="sub">
          {"“" + r.title + "” and its comments will be deleted for everyone in the family. " +
            (planned
              ? `It's on your meal planner ${planned === 1 ? "once" : planned + " times"}, and will come off that and anyone else's. `
              : "It will also come off any family member's meal planner. ") +
            "Dishes people logged from it stay in their cooking logs. This can't be undone."}
        </p>
        <p className="form-error" role="alert">{error ?? ""}</p>
        <div className="confirm-actions">
          <button className="btn" onClick={() => setOverlay({ kind: "recipe", recipeId: r.id })} disabled={busy} autoFocus>
            Keep recipe
          </button>
          <button className="btn danger" onClick={remove} disabled={busy}>
            {busy ? "Deleting…" : "Delete recipe"}
          </button>
        </div>
      </div>
    </Backdrop>
  );
}

export function Toast() {
  const { toastMessage } = useApp();
  return (
    <div className={"toast" + (toastMessage ? " show" : "")} role="status">
      {toastMessage}
    </div>
  );
}
