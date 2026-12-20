"use client";

// Everything the three pages share: the meal calendar, grocery ticks, the open pop-ups and the toast.
// It lives in the layout, so moving between pages keeps it, just like the original single page did.
// Reloading the page starts fresh, as in the original. Saving to a database comes with accounts.

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import { ALL_COLLECTIONS, DEFAULT_PLAN, recipeById } from "@/lib/data";
import { defaultWeekStart, fmtDayLabel, mondayOf, parseIso, TODAY } from "@/lib/dates";
import type { Plan, SlotKey } from "@/lib/types";

/** Which pop-up is open, and what it is about. */
export type Overlay =
  | { kind: "recipe"; recipeId: string }
  | { kind: "slotPicker"; iso: string; slot: SlotKey }
  | { kind: "dayPicker"; recipeId: string; servings?: number }
  | { kind: "confirm"; iso: string; slot: SlotKey; recipe: string; servings: number }
  | null;

type AppState = {
  plan: Plan;
  setPlan: React.Dispatch<React.SetStateAction<Plan>>;
  doneItems: Record<string, boolean>;
  setDoneItems: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  homeItems: Record<string, boolean>;
  setHomeItems: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;

  // Calendar month on show (month is 0-based: 11 = December)
  viewYear: number;
  viewMonth: number;
  setView: (year: number, month: number) => void;

  // Planner: week or month view, and the Monday of the week on show
  calView: "week" | "month";
  setCalView: (v: "week" | "month") => void;
  weekStart: Date;
  setWeekStart: (d: Date) => void;

  groceryWeek: Date;
  setGroceryWeek: (d: Date) => void;

  // Home page filters
  search: string;
  setSearch: (s: string) => void;
  cuisine: string;
  setCuisine: (c: string) => void;
  healthyOnly: boolean;
  setHealthyOnly: (b: boolean) => void;
  activeCollection: string;
  setActiveCollection: (c: string) => void;

  overlay: Overlay;
  setOverlay: (o: Overlay) => void;
  closeOverlays: () => void;

  toastMessage: string | null;
  toast: (msg: string) => void;

  /** Put a recipe in a slot, asking first if a different recipe is already there. */
  chooseMeal: (iso: string, slot: SlotKey, recipeId: string, servings: number) => void;
  /** Called when the person confirms replacing a meal. */
  confirmReplace: () => void;
};

const Ctx = createContext<AppState | null>(null);

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useApp must be used inside <AppStateProvider>");
  return v;
}

/** A deep copy, so editing the calendar never changes the starting plan. */
function freshPlan(): Plan {
  return JSON.parse(JSON.stringify(DEFAULT_PLAN));
}

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [plan, setPlan] = useState<Plan>(freshPlan);
  const [doneItems, setDoneItems] = useState<Record<string, boolean>>({});
  const [homeItems, setHomeItems] = useState<Record<string, boolean>>({});
  const [viewYear, setViewYear] = useState(TODAY.getFullYear());
  const [viewMonth, setViewMonth] = useState(TODAY.getMonth());
  const [calView, setCalView] = useState<"week" | "month">("week");
  const [weekStart, setWeekStart] = useState<Date>(() => mondayOf(TODAY));
  const [groceryWeek, setGroceryWeek] = useState<Date>(defaultWeekStart);
  const [search, setSearch] = useState("");
  const [cuisine, setCuisine] = useState("");
  const [healthyOnly, setHealthyOnly] = useState(false);
  const [activeCollection, setActiveCollection] = useState(ALL_COLLECTIONS);
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const toast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMessage(null), 2600);
  }, []);

  const setView = useCallback((year: number, month: number) => {
    setViewYear(year);
    setViewMonth(month);
  }, []);

  const closeOverlays = useCallback(() => setOverlay(null), []);

  const placeMeal = useCallback(
    (iso: string, slot: SlotKey, recipeId: string, servings: number) => {
      setPlan((p) => ({ ...p, [iso]: { ...p[iso], [slot]: { recipe: recipeId, servings } } }));
    },
    [],
  );

  const chooseMeal = useCallback(
    (iso: string, slot: SlotKey, recipeId: string, servings: number) => {
      const existing = plan[iso]?.[slot];
      if (existing && existing.recipe !== recipeId) {
        setOverlay({ kind: "confirm", iso, slot, recipe: recipeId, servings });
        return;
      }
      setOverlay(null);
      placeMeal(iso, slot, recipeId, servings);
      toast(recipeById(recipeId)!.title + " added to " + fmtDayLabel(parseIso(iso)) + ". Grocery list updated.");
      router.push("/calendar");
    },
    [plan, placeMeal, toast, router],
  );

  const confirmReplace = useCallback(() => {
    if (overlay?.kind !== "confirm") return;
    placeMeal(overlay.iso, overlay.slot, overlay.recipe, overlay.servings);
    setOverlay(null);
    toast(recipeById(overlay.recipe)!.title + " is in. Grocery list updated.");
    router.push("/calendar");
  }, [overlay, placeMeal, toast, router]);

  const value = useMemo<AppState>(
    () => ({
      plan, setPlan, doneItems, setDoneItems, homeItems, setHomeItems,
      viewYear, viewMonth, setView, calView, setCalView, weekStart, setWeekStart, groceryWeek, setGroceryWeek,
      search, setSearch, cuisine, setCuisine, healthyOnly, setHealthyOnly, activeCollection, setActiveCollection,
      overlay, setOverlay, closeOverlays, toastMessage, toast, chooseMeal, confirmReplace,
    }),
    [plan, doneItems, homeItems, viewYear, viewMonth, setView, calView, weekStart, groceryWeek, search, cuisine, healthyOnly,
      activeCollection, overlay, closeOverlays, toastMessage, toast, chooseMeal, confirmReplace],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Fresh copy of the starting calendar, for the "Reset calendar" button. */
export { freshPlan };
