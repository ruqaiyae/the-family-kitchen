"use client";

// Home: intro, stats, hero photo, filters and the recipe grid.
import Image from "next/image";
import heroImg from "@/images/recipes/chicken-biryani.jpg";
import { ALL_COLLECTIONS, COLLECTIONS } from "@/lib/data";
import { RECIPES } from "@/lib/recipes";
import type { Recipe } from "@/lib/types";
import { useApp } from "./AppState";

const CUISINES = Array.from(new Set(RECIPES.map((r) => r.cuisine))).sort();

export function HomePage() {
  const {
    search, setSearch, cuisine, setCuisine, healthyOnly, setHealthyOnly,
    activeCollection, setActiveCollection, setOverlay,
  } = useApp();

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

  return (
    <section className="page" id="page-home">
      <p className="lede">
        A home for the recipes a family actually cooks, organised into collections, searchable in seconds, and ready
        to turn into a week of dinners and one grocery list.
      </p>
      <div className="stats">
        <div className="stat"><b>{RECIPES.length}</b><span>recipes</span></div>
        <div className="stat"><b>{COLLECTIONS.length - 1}</b><span>collections</span></div>
        <div className="stat"><b>{CUISINES.length}</b><span>cuisines</span></div>
        <div className="stat"><b>Auto-built</b><span>grocery list from the calendar</span></div>
      </div>
      <div className="hero-img">
        <Image
          src={heroImg}
          alt="A bowl of chicken biryani with cucumber raita on the side"
          priority
          sizes="(max-width: 1120px) 100vw, 1088px"
        />
      </div>
      <div className="sec-head">
        <div>
          <h2>Recipes</h2>
          <p>
            Browse by collection, search by name or ingredient, or filter by cuisine. Open any recipe for ingredients
            and steps, then add it straight to the week.
          </p>
        </div>
      </div>

      <div className="filters">
        <div className="filter-row">
          <div className="search">
            <input
              type="search"
              placeholder="Search recipes or ingredients… e.g. yogurt, chicken, tacos"
              aria-label="Search recipes"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select aria-label="Filter by cuisine" value={cuisine} onChange={(e) => setCuisine(e.target.value)}>
            <option value="">All cuisines</option>
            {CUISINES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <button className="toggle-btn" aria-pressed={healthyOnly} onClick={() => setHealthyOnly(!healthyOnly)}>
            Healthy only
          </button>
        </div>
        <div className="filter-row" role="group" aria-label="Filter by collection">
          {COLLECTIONS.map((t) => {
            const n = t === ALL_COLLECTIONS ? RECIPES.length : RECIPES.filter((r) => r.collection === t).length;
            return (
              <button key={t} className="chip" aria-pressed={t === activeCollection} onClick={() => setActiveCollection(t)}>
                {t + " · " + n}
              </button>
            );
          })}
        </div>
        <div className="count-line">{"Showing " + list.length + " of " + RECIPES.length + " recipes"}</div>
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
    </section>
  );
}

function RecipeCard({ r, onView, onAdd }: { r: Recipe; onView: () => void; onAdd: () => void }) {
  return (
    <article className="card">
      <div className="ph">
        {r.img ? (
          <Image src={r.img} alt={r.alt || r.title} fill sizes="(max-width: 600px) 100vw, 280px" />
        ) : (
          <div className="noimg" aria-hidden="true">{r.title.charAt(0)}</div>
        )}
        {r.healthy && <span className="badge healthy" style={{ left: "auto", right: 10 }}>Healthy</span>}
        {r.incomplete && <span className="badge">Incomplete</span>}
      </div>
      <div className="body">
        <h3>{r.title}</h3>
        <div className="tags">
          <span className="tag">{r.collection}</span>
          <span className="tag">{r.cuisine}</span>
        </div>
        <p className="desc">{r.description}</p>
        <div className="meta">
          <span><span aria-hidden="true">⏱</span> {r.minutes} min</span>
          <span>Serves {r.servings}</span>
        </div>
        <div className="actions">
          <button className="btn primary" onClick={onView}>View recipe</button>
          <button className="btn" onClick={onAdd}>+ Calendar</button>
        </div>
      </div>
    </article>
  );
}
