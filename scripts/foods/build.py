"""Builds lib/foods.json, the small food list behind the nutrition estimates.

Source: USDA FoodData Central, SR Legacy (April 2018), public domain (CC0). Download
FoodData_Central_sr_legacy_food_csv_2018-04.zip from https://fdc.nal.usda.gov/download-datasets,
unzip it anywhere outside the project, then run:  python3 scripts/foods/build.py <that folder>

Every number comes from that data. picks.txt only says which entry each ingredient name means.
"""
import csv, json, pathlib, re, sys

here = pathlib.Path(__file__).parent
data = next(pathlib.Path(sys.argv[1]).rglob("food_portion.csv")).parent
rows = lambda name: csv.DictReader(open(data / (name + ".csv"), encoding="utf-8"))

# calories, protein, carbs, fat, fibre, sugar (grams), sodium (mg), all per 100 g
NUTRIENTS = {"1008": 0, "1003": 1, "1005": 2, "1004": 3, "1079": 4, "2000": 5, "1093": 6}
CUP, TBSP, TSP = 236.588, 14.7868, 4.92892

# Some names end with a note about a US food programme, which nobody needs to see.
PROGRAMME = " (Includes foods for USDA's Food Distribution Program)"
ids = {r["description"].strip().removesuffix(PROGRAMME): r["fdc_id"] for r in rows("food")}
problems, volumes, foods, names, wanted = [], [], [], {}, {}
for n, line in enumerate((here / "picks.txt").read_text(encoding="utf-8").splitlines(), 1):
    if not line.strip() or line.startswith("#"):
        continue
    parts = [p.strip() for p in line.split(" | ")] + [""] * 3
    aliases, usda, each, extra = [a.strip() for a in parts[0].split(",")], parts[1], parts[2], parts[3]
    food = {"usda": None if usda == "-" else usda}
    if extra.startswith("small"):
        food["small"] = True
        extra = extra[5:].strip()
    if usda != "-":
        if usda not in ids:
            problems.append(f"line {n}: no USDA food called {usda!r}")
            continue
        wanted.setdefault(ids[usda], []).append((food, each, dict(re.findall(r"(\w+)=(.+?)(?=\s\w+=|$)", extra)), n))
    for a in aliases:
        if a in names:
            problems.append(f"line {n}: {a!r} is already used")
        names[a] = len(foods)
    foods.append(food)

nutrients = {i: [None] * 7 for i in wanted}
borrowed = {ids[extra["volume"]] for uses in wanted.values() for _, _, extra, _ in uses if "volume" in extra}
for r in rows("food_nutrient"):
    if r["fdc_id"] in wanted and r["nutrient_id"] in NUTRIENTS:
        nutrients[r["fdc_id"]][NUTRIENTS[r["nutrient_id"]]] = round(float(r["amount"]), 2)
portions = {i: {} for i in [*wanted, *borrowed]}
for v in nutrients.values():
    # No carbs to speak of means no sugar or fibre either, even where the USDA left them blank.
    if v[2] is not None and v[2] < 1:
        v[4], v[5] = v[4] or 0, v[5] or 0
for r in sorted(rows("food_portion"), key=lambda r: int(r["seq_num"] or 0)):
    if r["fdc_id"] in portions and float(r["amount"] or 0):
        portions[r["fdc_id"]].setdefault(r["modifier"].strip(), float(r["gram_weight"]) / float(r["amount"]))

for i, uses in wanted.items():
    for food, each, extra, n in uses:
        if any(v is None for v in nutrients[i][:4]):
            problems.append(f"line {n}: {food['usda']!r} has no calories, protein, carbs or fat")
        food["per100"] = nutrients[i]
        # Grams in one millilitre, from the cup, tablespoon or teaspoon the USDA weighed.
        pick = extra.pop("cup", None)
        by_volume = portions[ids[extra.pop("volume")]] if "volume" in extra else portions[i]
        for unit, ml in ((r"cups?", CUP), (r"tbsps?|tablespoons?", TBSP), (r"tsps?|teaspoons?", TSP), (r"fl oz", 29.5735)):
            cups = {m: g for m, g in by_volume.items() if re.match(rf"({unit})\b", m) and "whipped" not in m.replace("yields 2 cups whipped", "")}
            # Recipes measure cheese by the shredded cup, not in lumps.
            how = pick if pick in cups else next((m for m in cups if "shredded" in m), None) or next(iter(cups), None)
            if how:
                hit = cups[how]
                volumes.append(f"{hit:.0f} g = {how} | {food['usda']}")
                food["gml"] = round(hit / ml, 3)
                break
        pieces = {}
        for key, want in [("each", each)] + list(extra.items()):
            if want in ("", "-"):
                continue
            hit = portions[i].get(want)
            if hit is None:
                problems.append(f"line {n}: {food['usda']!r} has no portion {want!r}, only {list(portions[i])}")
            else:
                pieces[key] = round(hit, 2)
        if pieces:
            food["pieces"] = pieces

if problems:
    sys.exit("\n".join(problems))
out = here.parent.parent / "lib" / "foods.json"
out.write_text("{\n\"foods\": [\n" + ",\n".join(json.dumps(f, ensure_ascii=False) for f in foods) + "\n],\n\"names\": " + json.dumps(names, ensure_ascii=False) + "\n}\n", encoding="utf-8")
print(len(foods), "foods,", len(names), "names,", out.stat().st_size, "bytes")
print("no sugar/fibre/sodium value:", [f["usda"] for f in foods if f.get("per100") and None in f["per100"][4:]])
if "--volumes" in sys.argv:
    print("\n".join(volumes))
print("no volume weight:", [f["usda"] for f in foods if f["usda"] and "gml" not in f])
