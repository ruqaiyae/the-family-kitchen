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

  return (
    <section className="page" id="page-groceries">
      <div className="sec-head">
        <div>
          <h2>Grocery list</h2>
          <p>
            Built automatically from the meal calendar, one Monday-to-Sunday week at a time. Quantities scale with the
            servings you set, the same ingredient from two recipes is combined into one line, and every line names the
            recipe it is for. Mark anything you already have at home so it drops off the shopping.
          </p>
        </div>
      </div>
      <div className="week-picker">
        <label htmlFor="weekSelect">Week</label>
        <select
          id="weekSelect"
          aria-label="Choose a week, Monday to Sunday"
          value={isoOf(groceryWeek)}
          onChange={(e) => setGroceryWeek(parseIso(e.target.value))}
        >
          {WEEK_OPTIONS.map((w) => (
            <option key={isoOf(w)} value={isoOf(w)}>{weekLabel(w)}</option>
          ))}
        </select>
        <button className="btn small" type="button" onClick={() => stepWeek(-1)}>← Earlier week</button>
        <button className="btn small" type="button" onClick={() => stepWeek(1)}>Later week →</button>
      </div>
      <div className="grocery-tools">
        <button className="btn primary small" onClick={copyList}>Copy list</button>
        <button className="btn small" onClick={() => { setDoneItems({}); toast("Ticked items cleared."); }}>
          Clear ticked items
        </button>
        <button
          className="btn small"
          onClick={() => {
            setPlan(freshPlan());
            setDoneItems({});
            setHomeItems({});
            toast("Calendar reset to how it started.");
          }}
        >
          Reset calendar
        </button>
      </div>
      <div className="progress-line">
        {total === 0
          ? ""
          : done + " of " + total + " items ticked off · " + atHome + " already at home · " +
            plannedMealCount(plan, groceryWeek) + " meals planned in the week of " + weekLabel(groceryWeek)}
      </div>
      <div className="gcols">
        {CATEGORY_ORDER.filter((c) => cats[c]).map((cat) => (
          <div key={cat} className="gcat">
            <h3>{cat}</h3>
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
                      {it.name}
                      {it.qty === null ? (
                        <span className="noqty">Quantity not listed (incomplete recipe)</span>
                      ) : (
                        <>: <b>{fmtQty(it.qty) + (it.unit ? " " + it.unit : "")}</b></>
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
      </div>
      <div className="empty" hidden={total > 0}>
        Nothing planned for this week yet. Add meals to the calendar and your list will build itself here.
      </div>

      <div className="history">
        <h3>Purchase history</h3>
        <p style={{ color: "var(--muted)", margin: 0 }}>
          Earlier weeks stay on record: what was planned, what was bought, and when the list was finished.
        </p>
        <div>
          {HISTORY.map((h) => (
            <div key={h.week} className="hweek">
              <h4>{h.week}</h4>
              <p>
                {h.finished}
                <br />
                Planned: {h.meals}
              </p>
              <ul>
                {h.bought.map((x) => <li key={x}>{x}</li>)}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
