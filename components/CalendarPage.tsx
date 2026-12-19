"use client";

// Meal calendar: one month, three slots a day (breakfast, main, salad).
import { recipeById, SLOTS } from "@/lib/data";
import { DOW_NAMES, isoOf, MONTH_NAMES, TODAY } from "@/lib/dates";
import type { SlotKey } from "@/lib/types";
import { useApp } from "./AppState";

export function CalendarPage() {
  const { plan, setPlan, viewYear, viewMonth, setView, setOverlay, toast } = useApp();

  const first = new Date(viewYear, viewMonth, 1);
  const lead = (first.getDay() + 6) % 7; // blank cells before the 1st (weeks start Monday)
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const todayIso = isoOf(TODAY);

  function changeServings(iso: string, slot: SlotKey, delta: number) {
    setPlan((p) => {
      const en = p[iso]?.[slot];
      if (!en) return p;
      const servings = en.servings + delta;
      if (servings < 1 || servings > 12) return p;
      return { ...p, [iso]: { ...p[iso], [slot]: { ...en, servings } } };
    });
  }

  function remove(iso: string, slot: SlotKey) {
    const title = recipeById(plan[iso]![slot]!.recipe)!.title;
    setPlan((p) => {
      const day = { ...p[iso] };
      delete day[slot];
      const next = { ...p, [iso]: day };
      if (!Object.keys(day).length) delete next[iso];
      return next;
    });
    toast(title + " removed. Grocery list updated.");
  }

  return (
    <section className="page" id="page-calendar">
      <div className="sec-head">
        <div>
          <h2>Meal calendar</h2>
          <p>
            A month at a glance. Every day has three slots: breakfast, main and salad. There is no lunch slot: lunch
            is leftovers from the day before.
          </p>
        </div>
      </div>
      <div className="try-note">
        <b>Try it:</b> tap <b>+ Add</b> on any empty slot, change the servings on a planned meal, or pick a new recipe
        for a slot that is already filled. The app asks before it replaces a meal, and names both recipes.
      </div>
      <div className="month-bar">
        <div className="month-nav">
          <button type="button" onClick={() => (viewMonth === 0 ? setView(viewYear - 1, 11) : setView(viewYear, viewMonth - 1))}>
            ← Prev
          </button>
        </div>
        <h3>{MONTH_NAMES[viewMonth] + " " + viewYear}</h3>
        <div className="month-nav">
          <button type="button" onClick={() => setView(TODAY.getFullYear(), TODAY.getMonth())}>This month</button>
          <button type="button" onClick={() => (viewMonth === 11 ? setView(viewYear + 1, 0) : setView(viewYear, viewMonth + 1))}>
            Next →
          </button>
        </div>
      </div>
      <div className="cal-weekdays" aria-hidden="true">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <span key={d}>{d}</span>)}
      </div>
      <div className="month-grid">
        {Array.from({ length: lead }, (_, b) => (
          <div key={"blank" + b} className="mday empty-cell" aria-hidden="true" />
        ))}
        {Array.from({ length: daysInMonth }, (_, i) => {
          const day = i + 1;
          const date = new Date(viewYear, viewMonth, day);
          const iso = isoOf(date);
          const dayPlan = plan[iso] || {};
          return (
            <div key={iso} className={"mday" + (iso === todayIso ? " today" : "")}>
              <div className="dnum">
                <span>{DOW_NAMES[date.getDay()].slice(0, 3) + " " + day}</span>
                {iso === todayIso && <span className="today-tag">Today</span>}
              </div>
              {SLOTS.map((s) => {
                const entry = dayPlan[s.key];
                const r = entry ? recipeById(entry.recipe) : undefined;
                return (
                  <div key={s.key} className="slot">
                    <div className="slot-label">{s.label}</div>
                    {entry && r ? (
                      <>
                        <div className="slot-meal">{r.title}</div>
                        <div className="slot-meta">
                          <button aria-label={"Fewer servings for " + r.title} onClick={() => changeServings(iso, s.key, -1)}>−</button>
                          <span>Serves {entry.servings}</span>
                          <button aria-label={"More servings for " + r.title} onClick={() => changeServings(iso, s.key, 1)}>+</button>
                          <button className="slot-x" onClick={() => setOverlay({ kind: "slotPicker", iso, slot: s.key })}>Change</button>
                          <button className="slot-x" onClick={() => remove(iso, s.key)}>Remove</button>
                        </div>
                      </>
                    ) : (
                      <button className="slot-add" onClick={() => setOverlay({ kind: "slotPicker", iso, slot: s.key })}>
                        {"+ Add " + s.label.toLowerCase()}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </section>
  );
}
