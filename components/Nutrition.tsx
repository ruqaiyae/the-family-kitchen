"use client";

// The nutrition estimate on a recipe. It's worked out in the browser each time, so it always
// matches the ingredients as they are now, including after an edit.
import foods from "@/lib/foods.json";
import { estimate, NUTRIENTS, type FoodData, type Left } from "@/lib/nutrition";
import type { Recipe } from "@/lib/types";

const grams = (g: number) => (g >= 10 ? Math.round(g) + " g" : g >= 1 ? Math.round(g * 10) / 10 + " g" : "under 1 g");
const leftText = (left: Left[]) => left.map((l) => `${l.name} (${l.why})`).join(", ");

/** Rounded, because more digits would look more exact than an estimate is. */
function shown(value: number | null, step: number, unit: string): string {
  if (value === null) return "Not known";
  if (value > 0 && value < step / 2) return `Under ${step} ${unit}`;
  return `${(Math.round(value / step) * step).toLocaleString("en")} ${unit}`;
}

export function Nutrition({ recipe: r }: { recipe: Recipe }) {
  if (!r.ingredients.length) return null;
  const { values, counted, left } = estimate(r.ingredients, r.servings, foods as FoodData);

  return (
    <section className="nutrition" aria-labelledby="nutritionTitle">
      <div className="nutrition-head">
        <h3 id="nutritionTitle">Nutrition</h3>
        {values && <span className="badge">Estimate</span>}
      </div>
      {!values ? (
        <p className="muted-note">
          There&apos;s no estimate for this recipe, because too much of it can&apos;t be counted. Not counted: {leftText(left)}.
        </p>
      ) : (
        <>
          <p className="muted-note">{r.servings ? "For one serving" : "For the whole recipe, because it doesn't say how many it serves"}</p>
          <dl>
            {NUTRIENTS.map((n, i) => (
              <div key={n.label}>
                <dt>{n.label}</dt>
                <dd>{shown(values[i], n.step, n.unit)}</dd>
              </div>
            ))}
          </dl>
          {left.length > 0 && <p className="nutrition-left"><b>Not counted:</b> {leftText(left)}.</p>}
          <details>
            <summary>How this is worked out</summary>
            <p>
              Each ingredient is matched to a food in the US Department of Agriculture&apos;s data and added up by weight, before
              cooking. Something counted in ones, like an onion, uses the USDA&apos;s typical weight. Brands, sizes and cooking change
              the real numbers, so don&apos;t rely on this for medical needs.
            </p>
            <ul>
              {counted.map((c, i) => (
                <li key={i}>
                  <b>{c.name}</b>, {grams(c.grams)}: {c.usda}
                </li>
              ))}
            </ul>
            <p>
              Source: <a href="https://fdc.nal.usda.gov/" target="_blank" rel="noopener noreferrer">USDA FoodData Central</a>, SR Legacy, 2018.
            </p>
          </details>
        </>
      )}
    </section>
  );
}
