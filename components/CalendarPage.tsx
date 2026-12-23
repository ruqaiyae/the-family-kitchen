"use client";

// Meal planner: a week (or a month) of three slots a day: breakfast, main and salad.
import { useState } from "react";
import Link from "next/link";
import { SLOTS } from "@/lib/data";
import { addDays, DOW_NAMES, fmtDayLabel, fmtShort, isoOf, mondayOf, MONTH_NAMES } from "@/lib/dates";
import type { SlotKey } from "@/lib/types";
import { useApp } from "./AppState";
import { Gate } from "./Gate";
import { Photo } from "./Photo";

function weekRange(start: Date): string {
  const end = addDays(start, 6);
  const tail = start.getMonth() === end.getMonth() ? String(end.getDate()) : fmtShort(end);
  return fmtShort(start) + " to " + tail + ", " + end.getFullYear();
}

export function CalendarPage() {
  return (
    <Gate page="planner">
      <Planner />
    </Gate>
  );
}

function Planner() {
  const {
    plan, viewYear, viewMonth, setView, calView, setCalView, weekStart, setWeekStart, setOverlay, today, recipeById,
    changeServings, removeMeal, me, partners, syncAsks,
  } = useApp();
  const TODAY = today;
  const todayIso = isoOf(TODAY);
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  // On phones the week shows one day at a time: today if it is in this week, else Monday.
  const [picked, setPicked] = useState<string | null>(null);
  const selectedIso = picked && days.some((d) => isoOf(d) === picked) ? picked : days.some((d) => isoOf(d) === todayIso) ? todayIso : isoOf(days[0]);

  const remove = removeMeal;

  /** One slot: the planned meal with its controls, or an "+ Add" button. A plain function, not a
   *  component, so the buttons are not rebuilt on every change and keep keyboard focus. */
  function renderSlot(iso: string, slot: SlotKey, label: string, compact?: boolean) {
    const entry = plan[iso]?.[slot];
    const r = entry ? recipeById(entry.recipe) : undefined;
    if (!entry || !r) {
      return (
        <button className="slot-add" onClick={() => setOverlay({ kind: "slotPicker", iso, slot })}>
          {"+ Add " + label.toLowerCase()}
        </button>
      );
    }
    const controls = (
      <>
        <div className="serv">
          <button aria-label={"Fewer servings for " + r.title} onClick={() => changeServings(iso, slot, -1)}>−</button>
          <span>Serves {entry.servings}</span>
          <button aria-label={"More servings for " + r.title} onClick={() => changeServings(iso, slot, 1)}>+</button>
        </div>
        <div className="m-actions">
          <button onClick={() => setOverlay({ kind: "slotPicker", iso, slot })} aria-label={"Change " + r.title}>Change</button>
          <button onClick={() => remove(iso, slot)} aria-label={"Remove " + r.title}>Remove</button>
        </div>
      </>
    );
    if (compact) {
      return (
        <>
          <div className="m-title">{r.title}</div>
          {controls}
        </>
      );
    }
    return (
      <div className="meal">
        <div className="m-img">
          {r.img ? <Photo src={r.img} alt="" fill sizes="200px" /> : <div className="noimg">No photo yet</div>}
        </div>
        <div className="m-body">
          <div className="m-title">{r.title}</div>
          {controls}
        </div>
      </div>
    );
  }

  const first = new Date(viewYear, viewMonth, 1);
  const lead = (first.getDay() + 6) % 7; // blank cells before the 1st (weeks start Monday)
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const selDate = days.find((d) => isoOf(d) === selectedIso)!;

  return (
    <section className="page" id="page-calendar">
      <div className="plan-head">
        <div className="intro">
          <h1 className="page-title">Meal planner</h1>
          <p>
            Every day has three slots: breakfast, main and salad. There is no lunch slot: lunch is leftovers from the
            day before.
          </p>
        </div>
      </div>
      {syncAsks > 0 && (
        <p className="form-note">
          {syncAsks === 1 ? "Someone in your family wants to share a planner with you. " : syncAsks + " family members want to share a planner with you. "}
          <Link href="/families#planner">Review the request</Link>
        </p>
      )}
      {partners.length > 0 && (
        <p className="synced-note">
          {"Synced with " + partners.join(" and ") + (partners.length === 1 ? ": you both" : ": you all") + " see and change this planner and its grocery list."}
        </p>
      )}
      {me?.isGuest && (
        <div className="try-note">
          <b>Try it:</b> tap <b>+ Add</b> on any empty slot, change the servings on a planned meal, or pick a new recipe
          for a slot that is already filled. The app asks before it replaces a meal, and names both recipes.
        </div>
      )}

      <div className="plan-bar">
        <div className="seg" role="group" aria-label="View">
          <button aria-pressed={calView === "week"} onClick={() => setCalView("week")}>Week</button>
          <button aria-pressed={calView === "month"} onClick={() => setCalView("month")}>Month</button>
        </div>
        <span className="spacer" />
        {calView === "week" ? (
          <>
            <button className="icon-btn" aria-label="Previous week" onClick={() => setWeekStart(addDays(weekStart, -7))}>←</button>
            <h2 aria-live="polite">{weekRange(weekStart)}</h2>
            <button className="icon-btn" aria-label="Next week" onClick={() => setWeekStart(addDays(weekStart, 7))}>→</button>
            <button className="btn small today-btn" onClick={() => setWeekStart(mondayOf(TODAY))}>This week</button>
          </>
        ) : (
          <>
            <button className="icon-btn" aria-label="Previous month" onClick={() => (viewMonth === 0 ? setView(viewYear - 1, 11) : setView(viewYear, viewMonth - 1))}>←</button>
            <h2 aria-live="polite">{MONTH_NAMES[viewMonth] + " " + viewYear}</h2>
            <button className="icon-btn" aria-label="Next month" onClick={() => (viewMonth === 11 ? setView(viewYear + 1, 0) : setView(viewYear, viewMonth + 1))}>→</button>
            <button className="btn small today-btn" onClick={() => setView(TODAY.getFullYear(), TODAY.getMonth())}>This month</button>
          </>
        )}
      </div>

      {calView === "week" ? (
        <>
          {/* Wide screens: the whole week as a grid */}
          <div className="week-scroll">
            <div className="week">
              <span />
              {days.map((d) => {
                const iso = isoOf(d);
                return (
                  <div key={iso} className={"wday" + (iso === todayIso ? " today" : "")}>
                    <span>{DOW_NAMES[d.getDay()].slice(0, 3)}</span>
                    <b>{d.getDate()}</b>
                    {iso === todayIso && <em>Today</em>}
                  </div>
                );
              })}
              {SLOTS.map((s) => (
                <Row key={s.key} label={s.label}>
                  {days.map((d) => (
                    <div key={isoOf(d)} aria-label={s.label + ", " + fmtDayLabel(d)} role="group">
                      {renderSlot(isoOf(d), s.key, s.label)}
                    </div>
                  ))}
                </Row>
              ))}
            </div>
          </div>

          {/* Phones: pick a day, then see its three slots */}
          <div className="day-strip" role="group" aria-label="Day">
            {days.map((d) => {
              const iso = isoOf(d);
              return (
                <button
                  key={iso}
                  aria-pressed={iso === selectedIso}
                  aria-label={fmtDayLabel(d) + (iso === todayIso ? ", today" : "")}
                  className={iso === todayIso ? "today" : undefined}
                  onClick={() => setPicked(iso)}
                >
                  {DOW_NAMES[d.getDay()].slice(0, 3)}
                  <b>{d.getDate()}</b>
                </button>
              );
            })}
          </div>
          <div className="day-list">
            <h3>{(selectedIso === todayIso ? "Today, " : "") + fmtDayLabel(selDate)}</h3>
            {SLOTS.map((s) => (
              <div key={s.key} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <span className="slot-label">{s.label}</span>
                {renderSlot(selectedIso, s.key, s.label)}
              </div>
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="cal-weekdays" aria-hidden="true">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <span key={d}>{d}</span>)}
          </div>
          <div className="month-grid">
            {Array.from({ length: lead }, (_, b) => (
              <div key={"blank" + b} className="mday empty-cell" aria-hidden="true" />
            ))}
            {Array.from({ length: daysInMonth }, (_, i) => {
              const date = new Date(viewYear, viewMonth, i + 1);
              const iso = isoOf(date);
              return (
                <div key={iso} className={"mday" + (iso === todayIso ? " today" : "")}>
                  <div className="dnum">
                    <span>{DOW_NAMES[date.getDay()].slice(0, 3) + " " + (i + 1)}</span>
                    {iso === todayIso && <span className="today-tag">Today</span>}
                  </div>
                  {SLOTS.map((s) => (
                    <div key={s.key} className="mslot">
                      <span className="slot-label">{s.label}</span>
                      {renderSlot(iso, s.key, s.label, true)}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}

/** A row label followed by its seven cells, laid straight into the week grid. */
function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <span className="slot-label">{label}</span>
      {children}
    </>
  );
}
