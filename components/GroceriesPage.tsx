"use client";

// Grocery list for one Monday-to-Sunday week, built from the meal calendar, plus purchase history.
import { HISTORY } from "@/lib/data";
import { isoOf, parseIso, WEEK_OPTIONS, weekLabel } from "@/lib/dates";
import { CATEGORY_ORDER, fmtQty, groceryData, groceryText, plannedMealCount } from "@/lib/grocery";
import { freshPlan, useApp } from "./AppState";

export function GroceriesPage() {
  const {
    plan, setPlan, doneItems, setDoneItems, homeItems, setHomeItems, groceryWeek, setGroceryWeek, toast,
  } = useApp();

  const cats = groceryData(plan, groceryWeek);
  let total = 0, done = 0, atHome = 0;
  for (const c of CATEGORY_ORDER) {
    for (const it of cats[c] ?? []) {
      total++;
      if (doneItems[it.key]) done++;
      if (homeItems[it.key]) atHome++;
    }
  }

  function stepWeek(n: number) {
    const idx = WEEK_OPTIONS.findIndex((w) => isoOf(w) === isoOf(groceryWeek));
    const next = idx + n;
    if (next < 0 || next >= WEEK_OPTIONS.length) return;
    setGroceryWeek(WEEK_OPTIONS[next]);
  }

  function copyList() {
    const txt = groceryText(plan, groceryWeek, homeItems);
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(txt).then(
        () => toast("Grocery list copied."),
        () => toast("Copy was blocked. Your list is on screen to screenshot."),
      );
    } else {
      toast("Copy isn't available here. Your list is on screen to screenshot.");
    }
  }

  const meals = plannedMealCount(plan, groceryWeek);
  const pct = total ? Math.round((done / total) * 100) : 0;

  return (
    <section className="page" id="page-groceries">
      <div className="groc">
        <aside>
          <h1 className="page-title">Groceries</h1>
          <p>
            Built automatically from the meal planner, one Monday-to-Sunday week at a time. Quantities scale with the
            servings you set, the same ingredient from two recipes is combined into one line, and every line names the
            recipe it is for. Mark anything you already have at home so it drops off the shopping.
          </p>
          <label className="field">
            Week
            <select value={isoOf(groceryWeek)} onChange={(e) => setGroceryWeek(parseIso(e.target.value))}>
              {WEEK_OPTIONS.map((w) => (
                <option key={isoOf(w)} value={isoOf(w)}>{weekLabel(w)}</option>
              ))}
            </select>
          </label>
          <div className="week-steps">
            <button className="btn small" type="button" onClick={() => stepWeek(-1)}>← Earlier</button>
            <button className="btn small" type="button" onClick={() => stepWeek(1)}>Later →</button>
          </div>
          {total > 0 && (
            <div className="progress">
              <div className="p-top">
                <b>{done + " of " + total + " ticked"}</b>
                <span>{meals + (meals === 1 ? " meal" : " meals") + (atHome ? " · " + atHome + " at home" : "")}</span>
              </div>
              <div className="bar" role="progressbar" aria-label="Items ticked" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
                <div style={{ width: pct + "%" }} />
              </div>
            </div>
          )}
          <div className="groc-actions">
          <button className="btn primary block" onClick={copyList}>Copy list</button>
          <button className="btn block" onClick={() => { setDoneItems({}); toast("Ticked items cleared."); }}>
            Clear ticked
          </button>
          <button
            className="btn block"
            onClick={() => {
              setPlan(freshPlan());
              setDoneItems({});
              setHomeItems({});
              toast("Planner reset to how it started.");
            }}
          >
            Reset planner
          </button>
          </div>

        </aside>

        <div className="list-col">
        <div className="list" aria-label="Shopping list" role="region">
          {CATEGORY_ORDER.filter((c) => cats[c]).map((cat) => (
            <div key={cat} className="gcat">
              <h2>
                {cat}
                <span>{cats[cat]!.length + (cats[cat]!.length === 1 ? " item" : " items")}</span>
              </h2>
              {cats[cat]!.map((it) => {
                const isDone = !!doneItems[it.key];
                const isHome = !!homeItems[it.key];
                return (
                  <div key={it.key} className={"gitem-wrap" + (isHome ? " at-home" : "")}>
                    <button
                      className={"gitem" + (isDone ? " done" : "")}
                      aria-pressed={isDone}
                      onClick={() => setDoneItems((d) => ({ ...d, [it.key]: !d[it.key] }))}
                    >
                      <span className="box" aria-hidden="true">{isDone ? "✓" : ""}</span>
                      <span className="gtext">
                        <span className="gname">{it.name}</span>
                        {it.qty === null ? (
                          <span className="noqty">Quantity not listed (incomplete recipe)</span>
                        ) : (
                          <span className="qty">{fmtQty(it.qty) + (it.unit ? " " + it.unit : "")}</span>
                        )}
                        <span className="from">for {it.from.join(", ")}</span>
                      </span>
                    </button>
                    <button
                      className="have-btn"
                      aria-pressed={isHome}
                      onClick={() => setHomeItems((h) => ({ ...h, [it.key]: !h[it.key] }))}
                    >
                      {isHome ? "✓ Already have at home" : "Have it at home"}
                    </button>
                  </div>
                );
              })}
            </div>
          ))}
          <div className="empty" hidden={total > 0}>
            Nothing planned for this week yet. Add meals to the planner and your list will build itself here.
          </div>
        </div>
          <div className="history">
          <h2>Past lists</h2>
          {HISTORY.map((h) => (
            <details key={h.week}>
              <summary>{h.week}</summary>
              <p>{h.finished}</p>
              <p>Planned: {h.meals}</p>
              <ul>
                {h.bought.map((x) => <li key={x}>{x}</li>)}
              </ul>
            </details>
          ))}
        </div>
        </div>
      </div>
    </section>
  );
}
