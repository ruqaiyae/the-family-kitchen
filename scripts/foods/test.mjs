// Checks the nutrition estimates. Run with: node --experimental-strip-types scripts/foods/test.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { estimate } from "../../lib/nutrition.ts";

const data = JSON.parse(fs.readFileSync(new URL("../../lib/foods.json", import.meta.url), "utf8"));
const ing = (qty, unit, name, category = "Pantry", amountText = "") => ({ qty, unit, name, category, amountText });
const none = (name, category, amountText = "") => ing(null, "", name, category, amountText);
const run = (list, servings = 1) => estimate(list, servings, data);
const grams = (qty, unit, name) => run([ing(qty, unit, name)]).counted[0]?.grams;
const near = (a, b, by = 0.5) => assert.ok(Math.abs(a - b) <= by, `${a} is not near ${b}`);

test("adds up by hand: 200 g flour and 100 g butter for 4", () => {
  const { values } = run([ing(200, "g", "All-purpose flour"), ing(100, "g", "Butter")], 4);
  near(values[0], (2 * 364 + 717) / 4, 1);
});
test("turns amounts into grams", () => {
  near(grams(1, "cup", "all-purpose flour"), 125, 1);
  near(grams(2, "tbsp", "olive oil"), 27, 0.5);
  near(grams(1, "lb", "ground beef"), 453.6);
  near(grams(2, "lbs", "boneless, skinless chicken thighs, cut into 1-inch pieces"), 907, 1);
  near(grams(1, "cup", "heavy cream"), 238, 1);
  near(grams(1, "cup", "almond flour"), 95, 1);
  near(grams(1, "cup", "shredded cheddar cheese"), 113, 1);
  near(grams(2, "", "eggs"), 100);
  near(grams(2, "large", "eggs"), 100);
  near(grams(3, "", "garlic cloves"), 9);
  near(grams(3, "cloves", "Garlic"), 9);
  near(grams(2, "stalks", "celery"), 80);
  near(grams(1, "stick", "unsalted butter"), 113, 1);
  near(grams(1, "Tablespoon.", "honey"), 21, 0.5);
  near(run([none("chickpeas", "Protein", "1 (14-ounce) can")]).counted[0].grams, 253);
  near(run([none("diced tomatoes", "Pantry", "1 (14-ounce) can")]).counted[0].grams, 396.9);
  near(grams(1, "can", "black beans") ?? 0, 0);
});
test("reads names however they're written", () => {
  for (const n of ["Yellow onions, finely chopped", "large onion", "onion (diced)", "Chopped fresh onion"]) assert.equal(run([ing(1, "", n)]).counted[0]?.usda, "Onions, raw", n);
  assert.match(run([ing(1, "cup", "chickpeas, canned")]).counted[0]?.usda ?? run([ing(100, "g", "chickpeas, canned")]).counted[0].usda, /^Chickpeas.*canned/);
  assert.equal(run([ing(3, "tbsp", "unsalted butter (melted and cooled, or neutral oil, plus more for the p")]).counted[0]?.usda, "Butter, without salt");
  assert.equal(run([ing(2, "", "Green chillies")]).counted.length, 1);
  assert.match(run([ing(100, "g", "tomatoes, chopped")]).counted[0].usda, /^Tomatoes, red, ripe, raw/);
});
test("never reads a different food into a name", () => {
  for (const n of ["butter chicken", "almond milk", "tomato soup", "chicken sausage", "vegan butter", "butter or oil", "egg substitute", "cooked chicken breast", "peanut sauce", "ground mutton", "butter, or oil", "chicken breast, cooked", "tomatoes, sun-dried in oil", "beef, bean and rice mix"])
    assert.equal(run([ing(100, "g", n)]).counted.length, 0, n);
});
test("an ingredient with no amount is left out and named", () => {
  const list = [ing(200, "g", "flour"), ing(100, "g", "sugar"), ing(2, "", "eggs"), ing(100, "ml", "milk"), none("butter", "Dairy")];
  const e = run(list);
  assert.ok(e.values);
  assert.deepEqual(e.left, [{ name: "butter", why: "no amount given" }]);
  assert.ok(run([ing(200, "g", "flour"), ing(2, "", "eggs"), none("maple syrup (for serving)")]).values, "extras don't stop the estimate");
  assert.equal(run([...list.slice(0, 4), none("butter", "Dairy", "2 to 3 tbsp")]).left[0].why, "the amount isn't exact");
});
test("no estimate when a main part is missing", () => {
  const base = [ing(200, "g", "flour"), ing(100, "g", "sugar"), ing(2, "", "eggs", "Protein"), ing(100, "ml", "milk"), ing(50, "g", "butter")];
  assert.equal(run([...base, none("chicken thighs", "Protein")]).values, null, "meat with no amount");
  assert.equal(run([...base, ing(500, "g", "dosa batter")]).values, null, "a heavy unknown food");
  assert.equal(run([ing(900, "g", "Mutton, bone-in", "Protein"), ing(300, "g", "tomato passata")]).values, null, "bone-in meat");
  assert.equal(run([...base, ing(4, "", "vegetable samosas", "Bakery")]).values, null, "a dish we can't weigh");
  assert.equal(run([...base, none("basmati rice", "Pantry")]).values, null, "rice with no amount");
  assert.equal(run([]).values, null, "nothing at all");
  assert.equal(run([ing(1, "tsp", "turmeric")]).values, null, "only spices");
});
test("frying oil isn't counted as eaten", () => {
  const e = run([ing(500, "g", "potatoes"), ing(1, "tsp", "salt"), ing(500, "ml", "oil for frying")]);
  assert.ok(!e.counted.some((c) => /Oil/.test(c.usda)));
});
test("salt with no amount hides the sodium, not the rest", () => {
  const e = run([ing(200, "g", "spaghetti"), none("salt", "Pantry", "to taste")]);
  assert.equal(e.values[6], null);
  assert.ok(e.values[0] > 700);
  assert.ok(run([ing(200, "g", "spaghetti"), ing(1, "tsp", "salt")]).values[6] > 2000);
});
test("per serving, or the whole recipe without servings", () => {
  near(run([ing(400, "g", "spaghetti")], 4).values[0] * 4, run([ing(400, "g", "spaghetti")], null).values[0]);
});
