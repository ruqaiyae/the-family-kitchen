"use client";

// Recipes: intro and search, tonight's planned dinner, filters and the recipe grid.
import Image from "next/image";
import Link from "next/link";
import heroImg from "@/images/recipes/chicken-biryani.jpg";
import { ALL_COLLECTIONS, collectionsOf } from "@/lib/data";
import { isoOf, MONTH_NAMES, DOW_NAMES } from "@/lib/dates";
import type { Recipe } from "@/lib/types";
import { useApp } from "./AppState";
import { Gate } from "./Gate";
import { Photo } from "./Photo";

export function HomePage() {
  return (
    <Gate page="home">
      <Recipes />
    </Gate>
  );
}

function Recipes() {
  const {
    search, setSearch, cuisine, setCuisine, healthyOnly, setHealthyOnly,
    activeCollection, setActiveCollection, setOverlay, plan, today, recipeById,
    familyRecipes: RECIPES, families, activeFamily, setActiveFamilyId,
  } = useApp();
  const COLLECTIONS = [ALL_COLLECTIONS, ...collectionsOf(RECIPES)];
  const CUISINES = Array.from(new Set(RECIPES.map((r) => r.cuisine).filter(Boolean))).sort();

  const q = search.trim().toLowerCase();
  const list = RECIPES.filter((r) => {
    if (activeCollection !== ALL_COLLECTIONS && r.collection !== activeCollection) return false;
    if (cuisine && r.cuisine !== cuisine) return false;
    if (healthyOnly && !r.healthy) return false;
    if (q) {
      const hay = (r.title + " " + r.collection + " " + r.cuisine + " " + r.ingredients.map((i) => i.name).join(" ")).toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  // Tonight's dinner comes from the meal planner: today's main, and the salad if there is one.
  const todayPlan = plan[isoOf(today)];
  const tonight = todayPlan?.main ? recipeById(todayPlan.main.recipe) : undefined;
  const side = todayPlan?.salad ? recipeById(todayPlan.salad.recipe) : undefined;
  const todayLabel = DOW_NAMES[today.getDay()].slice(0, 3) + " " + MONTH_NAMES[today.getMonth()].slice(0, 3) + " " + today.getDate();

  return (
    <section className="page" id="page-home">
      <div className="home-hero">
        <div className="intro">
          <p className="eyebrow">{activeFamily ? activeFamily.name : "The family recipe book"}</p>
          <h1 className="page-title">Every recipe the family actually cooks.</h1>
          <p className="lede">
            Organised into collections, searchable in seconds, and ready to turn into a week of dinners and one grocery
            list.
          </p>
          <label className="search">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <input
              type="search"
              placeholder={RECIPES.length ? "Search " + RECIPES.length + " recipes or ingredients, e.g. yogurt, tacos" : "Search recipes"}
              aria-label="Search recipes"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          {activeFamily && (
            <div className="hero-actions">
              <Link className="btn primary" href="/add">Add a recipe</Link>
            </div>
          )}
        </div>

        {tonight && todayPlan?.main ? (
          <button className="tonight" onClick={() => setOverlay({ kind: "recipe", recipeId: tonight.id })}>
            {tonight.img && (
              <Photo src={tonight.img} alt={tonight.alt || tonight.title} fill priority sizes="(max-width: 900px) 100vw, 480px" />
            )}
            <span className="shade">
              <span className="pill">{"Tonight · " + todayLabel}</span>
              <span className="t-title">{tonight.title}</span>
              <span className="t-meta">
                {[side ? "with " + side.title : "", tonight.minutes ? tonight.minutes + " min" : "", "Serves " + todayPlan.main.servings]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </span>
          </button>
        ) : (
          <div className="tonight">
            <Image src={heroImg} alt="A bowl of chicken biryani with cucumber raita on the side" fill priority sizes="(max-width: 900px) 100vw, 480px" />
          </div>
        )}
      </div>

      {families.length > 1 && (
        <label className="field family-pick">
          Family
          <select value={activeFamily?.id ?? ""} onChange={(e) => setActiveFamilyId(e.target.value)}>
            {families.map((f) => (
              <option key={f.id} value={f.id}>{f.name}</option>
            ))}
          </select>
        </label>
      )}

      {!activeFamily ? (
        <div className="empty">
          <p>You&apos;re not in a family yet. Start your family&apos;s recipe book, or join one with an invite code.</p>
          <Link className="btn primary" href="/families">Start or join a family</Link>
        </div>
      ) : !RECIPES.length ? (
        <div className="empty">
          <p>{activeFamily.name} has no recipes yet. Paste one in or add a photo, and we&apos;ll lay it out for you to check.</p>
          <Link className="btn primary" href="/add">Add a recipe</Link>
        </div>
      ) : (
      <>
      <div className="filters">
        <h2 className="filters-title">Collections</h2>
        <div className="filter-row chips" role="group" aria-label="Filter by collection">
          {COLLECTIONS.map((t) => (
            <button key={t} className="chip" aria-pressed={t === activeCollection} onClick={() => setActiveCollection(t)}>
              {t === ALL_COLLECTIONS ? "All " + RECIPES.length : t}
            </button>
          ))}
        </div>
        <div className="filter-row">
          <select aria-label="Filter by cuisine" value={cuisine} onChange={(e) => setCuisine(e.target.value)}>
            <option value="">All cuisines</option>
            {CUISINES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <button className="toggle-btn" aria-pressed={healthyOnly} onClick={() => setHealthyOnly(!healthyOnly)}>
            <span className="tick" aria-hidden="true">{healthyOnly ? "✓" : ""}</span>
            Healthy only
          </button>
          <span className="count-line" role="status">{"Showing " + list.length + " of " + RECIPES.length + " recipes"}</span>
        </div>
      </div>

      <div className="grid">
        {list.map((r) => (
          <RecipeCard
            key={r.id}
            r={r}
            onView={() => setOverlay({ kind: "recipe", recipeId: r.id })}
            onAdd={() => setOverlay({ kind: "dayPicker", recipeId: r.id })}
          />
        ))}
      </div>
      <div className="empty" hidden={list.length > 0}>
        No recipes match that search. Try a different word, or clear the filters.
      </div>
      </>
      )}
    </section>
  );
}

/** The photo fills the card and the words sit on a dark fade over it. Recipes without a photo get
 *  a plain green card with the same words. */
function RecipeCard({ r, onView, onAdd }: { r: Recipe; onView: () => void; onAdd: () => void }) {
  return (
    <article className="card">
      <button className={"open" + (r.img ? "" : " noimg")} onClick={onView}>
        {r.img ? (
          <Photo src={r.img} alt="" fill sizes="(max-width: 640px) 50vw, 300px" />
        ) : (
          <span className="initial" aria-hidden="true">{r.title.charAt(0)}</span>
        )}
        <span className="shade">
          {r.collection && <span className="c-coll">{r.collection}</span>}
          <span className="c-title">{r.title}</span>
          <span className="c-meta">
            {[r.minutes ? r.minutes + " min" : "", r.servings ? "Serves " + r.servings : "", r.cuisine].filter(Boolean).join(" · ")}
          </span>
        </span>
      </button>
      <span className="badges">
        {r.healthy && <span className="badge">Healthy</span>}
        {r.incomplete && <span className="badge incomplete">Incomplete</span>}
      </span>
      <button className="add" aria-label={"Add " + r.title + " to the meal planner"} title="Add to meal planner" onClick={onAdd}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
          <path d="M12 5v14M5 12h14" />
        </svg>
      </button>
    </article>
  );
}
