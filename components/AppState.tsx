"use client";

// Everything the three pages share: the signed-in person's kitchen (families, recipes, planner and
// grocery ticks, loaded from the database), the open pop-ups and the toast. Changes show at once
// and are saved in the background; if a save fails, the page says so and reloads what's saved.

import { usePathname, useRouter } from "next/navigation";
import { createContext, Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { ALL_COLLECTIONS } from "@/lib/data";
import { defaultWeekStart, fmtDayLabel, isoOf, mondayOf, parseIso, todayDate } from "@/lib/dates";
import * as db from "@/lib/kitchen";
import { createClient } from "@/lib/supabase/client";
import type { Family, Marks, Me, Plan, Recipe, SlotKey } from "@/lib/types";

/** Which pop-up is open, and what it is about. */
export type Overlay =
  | { kind: "recipe"; recipeId: string }
  | { kind: "slotPicker"; iso: string; slot: SlotKey }
  | { kind: "dayPicker"; recipeId: string; servings?: number }
  | { kind: "edit"; recipeId: string }
  | { kind: "delete"; recipeId: string }
  /** "I made this", or adding a photo to a dish that was logged without one. */
  | { kind: "cooked"; recipeId: string; dishId?: string }
  | { kind: "confirm"; iso: string; slot: SlotKey; recipe: string; servings: number }
  | null;

export type Status = "loading" | "signedOut" | "ready" | "error";

type AppState = {
  status: Status;
  today: Date;
  me: Me | null;
  families: Family[];
  activeFamily: Family | null;
  setActiveFamilyId: (id: string) => void;
  /** Recipes in the family on show. */
  familyRecipes: Recipe[];
  recipeById: (id: string) => Recipe | undefined;
  partners: string[];
  syncAsks: number;
  plan: Plan;
  marks: Marks;
  reload: () => Promise<void>;
  startGuest: (captchaToken?: string) => Promise<void>;
  guestStarting: boolean;
  guestError: string | null;

  removeMeal: (iso: string, slot: SlotKey) => void;
  changeServings: (iso: string, slot: SlotKey, delta: number) => void;
  toggleDone: (week: string, key: string) => void;
  toggleHome: (week: string, key: string) => void;
  clearTicked: (week: string) => void;
  resetPlanner: () => Promise<void>;

  // Planner month on show (month is 0-based: 11 = December)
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

const FAMILY_KEY = "tfk.family";
const SAVE_FAILED = "That change didn't save. Check your connection; the page now shows what's saved.";

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  // Set by <PathWatch>, which reads the page address inside Suspense (see the end of this file).
  const [pathname, setPathname] = useState<string | null>(null);
  // Today's date is read in the browser when the kitchen loads, never while the page is being
  // built ahead of time. Until then pages show "Loading", so this placeholder is never seen.
  const [today, setToday] = useState<Date>(() => new Date(2000, 0, 3));
  const dated = useRef(false);
  const [status, setStatus] = useState<Status>("loading");
  const [kitchen, setKitchen] = useState<db.Kitchen | null>(null);
  const [plan, setPlan] = useState<Plan>({});
  const [marks, setMarks] = useState<Marks>({});
  const [familyId, setFamilyId] = useState<string | null>(null);
  const [guestStarting, setGuestStarting] = useState(false);
  const [guestError, setGuestError] = useState<string | null>(null);

  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [calView, setCalView] = useState<"week" | "month">("week");
  const [weekStart, setWeekStart] = useState<Date>(today);
  const [groceryWeek, setGroceryWeek] = useState<Date>(today);
  const [search, setSearch] = useState("");
  const [cuisine, setCuisine] = useState("");
  const [healthyOnly, setHealthyOnly] = useState(false);
  const [activeCollection, setActiveCollection] = useState(ALL_COLLECTIONS);
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Whose kitchen is loaded: undefined before the first load, null when signed out.
  const loadedFor = useRef<string | null | undefined>(undefined);
  const lastPath = useRef<string | null>(null);

  const toast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMessage(null), Math.max(3200, msg.length * 70));
  }, []);

  /** Today's date, read once per visit; the planner and grocery list open on it. */
  const dateNow = useCallback(() => {
    const t = todayDate();
    if (!dated.current) {
      dated.current = true;
      setToday(t);
      setViewYear(t.getFullYear());
      setViewMonth(t.getMonth());
      setWeekStart(mondayOf(t));
      setGroceryWeek(defaultWeekStart(t));
    }
    return t;
  }, []);

  const reload = useCallback(async () => {
    try {
      const t = dateNow();
      let k = await db.loadKitchen();
      // A guest whose copy wasn't made (for example, the page closed half way) gets it now.
      if (k?.me.isGuest && !k.families.length) {
        await db.ensureGuestCopy(isoOf(t));
        k = await db.loadKitchen();
      }
      loadedFor.current = k?.me.id ?? null;
      setKitchen(k);
      setPlan(k?.plan ?? {});
      setMarks(k?.marks ?? {});
      if (k) {
        const saved = window.localStorage.getItem(FAMILY_KEY);
        setFamilyId((cur) => {
          const want = cur ?? saved;
          return k.families.some((f) => f.id === want) ? want : (k.families[0]?.id ?? null);
        });
      }
      setStatus(k ? "ready" : "signedOut");
    } catch {
      setStatus("error");
    }
  }, [dateNow]);

  // Load on first visit, and again whenever the signed-in person changes. Signing in and out
  // happens on the server, so also check after every page change.
  useEffect(() => {
    if (pathname === null) return; // wait for the page address, so the first load runs once
    // Joining a family or syncing planners happens on the families and invite pages, so
    // coming back from them reloads the kitchen even for the same person.
    const cameFrom = lastPath.current;
    lastPath.current = pathname;
    const changedElsewhere = !!cameFrom && /^\/(families|join)/.test(cameFrom) && !/^\/(families|join)/.test(pathname);
    let live = true;
    createClient()
      .auth.getSession()
      .then(({ data }) => {
        const id = data.session?.user.id ?? null;
        if (live && (id !== loadedFor.current || (id && changedElsewhere))) {
          if (loadedFor.current !== undefined) setStatus("loading");
          void reload();
        }
      });
    return () => {
      live = false;
    };
  }, [pathname, reload]);

  useEffect(() => {
    const { data } = createClient().auth.onAuthStateChange((event, session) => {
      // Supabase asks that nothing awaits inside this callback, so the reload runs just after it.
      if ((event === "SIGNED_IN" || event === "SIGNED_OUT") && (session?.user.id ?? null) !== loadedFor.current) {
        setTimeout(() => void reload(), 0);
      }
    });
    return () => data.subscription.unsubscribe();
  }, [reload]);

  const families = useMemo(() => kitchen?.families ?? [], [kitchen]);
  const activeFamily = families.find((f) => f.id === familyId) ?? null;
  const allRecipes = useMemo(() => kitchen?.recipes ?? [], [kitchen]);
  const familyRecipes = useMemo(() => allRecipes.filter((r) => r.familyId === familyId), [allRecipes, familyId]);
  const recipeIndex = useMemo(() => new Map(allRecipes.map((r) => [r.id, r])), [allRecipes]);
  const recipeById = useCallback((id: string) => recipeIndex.get(id), [recipeIndex]);

  const setActiveFamilyId = useCallback((id: string) => {
    setFamilyId(id);
    setActiveCollection(ALL_COLLECTIONS);
    setCuisine("");
    window.localStorage.setItem(FAMILY_KEY, id);
  }, []);

  /** Runs a save; if it fails, says so and shows what's really saved. */
  const save = useCallback(
    (work: Promise<void>) => {
      work.catch(() => {
        toast(SAVE_FAILED);
        void reload();
      });
    },
    [toast, reload],
  );

  const plannerId = kitchen?.plannerId ?? "";
  const myId = kitchen?.me.id ?? "";

  const placeMeal = useCallback(
    (iso: string, slot: SlotKey, recipeId: string, servings: number) => {
      setPlan((p) => ({ ...p, [iso]: { ...p[iso], [slot]: { recipe: recipeId, servings } } }));
      save(db.saveMeal(plannerId, myId, iso, slot, recipeId, servings));
    },
    [save, plannerId, myId],
  );

  const removeMeal = useCallback(
    (iso: string, slot: SlotKey) => {
      const title = recipeById(plan[iso]?.[slot]?.recipe ?? "")?.title ?? "Meal";
      setPlan((p) => {
        const day = { ...p[iso] };
        delete day[slot];
        const next = { ...p, [iso]: day };
        if (!Object.keys(day).length) delete next[iso];
        return next;
      });
      save(db.deleteMeal(plannerId, iso, slot));
      toast(title + " removed. Grocery list updated.");
    },
    [plan, recipeById, save, plannerId, toast],
  );

  const changeServings = useCallback(
    (iso: string, slot: SlotKey, delta: number) => {
      const en = plan[iso]?.[slot];
      if (!en) return;
      const servings = en.servings + delta;
      if (servings < 1 || servings > 12) return;
      placeMeal(iso, slot, en.recipe, servings);
    },
    [plan, placeMeal],
  );

  const setMark = useCallback(
    (week: string, key: string, change: (m: { done: boolean; atHome: boolean }) => { done: boolean; atHome: boolean }) => {
      const cur = marks[week]?.[key] ?? { done: false, atHome: false, at: "" };
      const next = change(cur);
      setMarks((m) => ({ ...m, [week]: { ...m[week], [key]: { ...next, at: new Date().toISOString() } } }));
      save(db.saveMark(plannerId, week, key, next.done, next.atHome));
    },
    [marks, save, plannerId],
  );
  const toggleDone = useCallback((week: string, key: string) => setMark(week, key, (m) => ({ ...m, done: !m.done })), [setMark]);
  const toggleHome = useCallback((week: string, key: string) => setMark(week, key, (m) => ({ ...m, atHome: !m.atHome })), [setMark]);

  const clearTicked = useCallback(
    (week: string) => {
      setMarks((m) => ({
        ...m,
        [week]: Object.fromEntries(Object.entries(m[week] ?? {}).map(([k, v]) => [k, { ...v, done: false }])),
      }));
      save(db.clearTicks(plannerId, week));
      toast("Ticked items cleared.");
    },
    [save, plannerId, toast],
  );

  const resetPlanner = useCallback(async () => {
    try {
      await db.resetGuestPlanner(isoOf(dateNow()));
      await reload();
      toast("Planner reset to how it started.");
    } catch {
      toast("The reset didn't work just now. Please try again.");
    }
  }, [dateNow, reload, toast]);

  const startGuest = useCallback(async (captchaToken?: string) => {
    setGuestStarting(true);
    setGuestError(null);
    try {
      await db.startGuest(isoOf(dateNow()), captchaToken);
      setStatus("loading");
      // Stay on the page they started from (the planner, groceries or Add a recipe).
      await reload();
    } catch (e) {
      setGuestError(
        e instanceof db.KitchenError && e.message === "busy"
          ? "Lots of guests just now. Please wait a few minutes and try again."
          : e instanceof db.KitchenError && e.message === "robot"
            ? "The check that you're not a robot didn't go through. Please try again."
            : "Opening the guest kitchen didn't work just now. Please try again.",
      );
    } finally {
      setGuestStarting(false);
    }
  }, [dateNow, reload]);

  const setView = useCallback((year: number, month: number) => {
    setViewYear(year);
    setViewMonth(month);
  }, []);

  const closeOverlays = useCallback(() => setOverlay(null), []);

  const chooseMeal = useCallback(
    (iso: string, slot: SlotKey, recipeId: string, servings: number) => {
      const existing = plan[iso]?.[slot];
      if (existing && existing.recipe !== recipeId) {
        setOverlay({ kind: "confirm", iso, slot, recipe: recipeId, servings });
        return;
      }
      setOverlay(null);
      placeMeal(iso, slot, recipeId, servings);
      toast((recipeById(recipeId)?.title ?? "Meal") + " added to " + fmtDayLabel(parseIso(iso)) + ". Grocery list updated.");
      router.push("/calendar");
    },
    [plan, placeMeal, toast, router, recipeById],
  );

  const confirmReplace = useCallback(() => {
    if (overlay?.kind !== "confirm") return;
    placeMeal(overlay.iso, overlay.slot, overlay.recipe, overlay.servings);
    setOverlay(null);
    toast((recipeById(overlay.recipe)?.title ?? "Meal") + " is in. Grocery list updated.");
    router.push("/calendar");
  }, [overlay, placeMeal, toast, router, recipeById]);

  const value = useMemo<AppState>(
    () => ({
      status, today, me: kitchen?.me ?? null, families, activeFamily, setActiveFamilyId, familyRecipes, recipeById,
      partners: kitchen?.partners ?? [], syncAsks: kitchen?.syncAsks ?? 0, plan, marks, reload, startGuest, guestStarting, guestError,
      removeMeal, changeServings, toggleDone, toggleHome, clearTicked, resetPlanner,
      viewYear, viewMonth, setView, calView, setCalView, weekStart, setWeekStart, groceryWeek, setGroceryWeek,
      search, setSearch, cuisine, setCuisine, healthyOnly, setHealthyOnly, activeCollection, setActiveCollection,
      overlay, setOverlay, closeOverlays, toastMessage, toast, chooseMeal, confirmReplace,
    }),
    [status, today, kitchen, families, activeFamily, setActiveFamilyId, familyRecipes, recipeById, plan, marks, reload,
      startGuest, guestStarting, guestError, removeMeal, changeServings, toggleDone, toggleHome, clearTicked, resetPlanner,
      viewYear, viewMonth, setView, calView, weekStart, groceryWeek, search, cuisine, healthyOnly, activeCollection,
      overlay, closeOverlays, toastMessage, toast, chooseMeal, confirmReplace],
  );

  return (
    <Ctx.Provider value={value}>
      <Suspense fallback={null}>
        <PathWatch onChange={setPathname} />
      </Suspense>
      {children}
    </Ctx.Provider>
  );
}

/** Reports the page address. Kept apart so the rest of the page can be built ahead of time. */
function PathWatch({ onChange }: { onChange: (path: string) => void }) {
  const pathname = usePathname();
  useEffect(() => onChange(pathname), [pathname, onChange]);
  return null;
}
