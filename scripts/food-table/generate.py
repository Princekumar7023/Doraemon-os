# Rebuilds app/src/features/health/foodTable.ts from the downloaded datasets (see README.md):
#   python -I generate.py <datasets folder> <output folder for the doc tables> <repo root>
import os, sys, json, csv, re, openpyxl
base, work, repo = sys.argv[1], sys.argv[2], sys.argv[3]
here = os.path.dirname(os.path.abspath(__file__))
spec = {}
exec(compile(open(here + "/spec.py", encoding="utf-8").read(), "spec", "exec"), spec)

def nutrient_208(x):
    for n in x.get("foodNutrients", []):
        if n.get("nutrient", {}).get("number") == "208" and "amount" in n:
            return float(n["amount"])
usda = {}
for tag, path, key in (("F", "/fndds/surveyDownload.json", "SurveyFoods"),
                       ("S", "/sr/FoodData_Central_sr_legacy_food_json_2018-04.json", "SRLegacyFoods")):
    for x in json.load(open(base + path, encoding="utf-8"))[key]:
        usda[tag + str(x["fdcId"])] = (nutrient_208(x), x["description"])
rd = csv.reader(open(base + "/ifct/package/index.csv", encoding="utf-8"))
head = next(rd)
col = [i for i, c in enumerate(head) if c.startswith("Energy")][0]
ifct = {r[0]: (round(float(r[col]) / 4.184), r[1]) for r in rd}
ws = openpyxl.load_workbook(base + "/indb/INDB.xlsx", read_only=True).worksheets[0]
rows = list(ws.iter_rows(values_only=True))
h = rows[0]
indb = {r[h.index("food_code")]: (r[h.index("energy_kcal")], r[h.index("food_name")]) for r in rows[1:]}
off = json.load(open(here + "/off_pick.json", encoding="utf-8"))

OFF_ID = {"parle-g":"8901719101007","marie":"8901063162242","good-day":"8901063092822","bourbon":"8901063139350",
 "monaco":"8901719135156","hide-seek":"8901719130144","fifty-fifty":"8901063016613","oreo":"0622201428501",
 "maggi":"8901058005608","yippee":"8901725005887","lays":"8901491503020","kurkure":"8901491361026",
 "bhujia":"8904063218124","moong-namkeen":"8904004403732","amul-butter":"8901262010016","toned-milk":"8901262150064",
 "amul-dahi":"8901262200677","amul-lassi":"8901262200189","dairy-milk":"7622201102197","kitkat":"8901058868036",
 "five-star":"7622201150419","frooti":"8902579103170","maaza":"8901764092206","bournvita":"8901233023724",
 "horlicks":"8901030976094","saffola-oats":"8901088068734","quaker-oats":"8901491103794","jam":"8901030831690",
 "mad-angles":"8901725013660"}
# Only one unconfirmed entry on Open Food Facts, so not used.
DROPPED = {"krackjack", "digestive", "milk-rusk", "soan-papdi", "amul-cheese", "munch", "gold-milk", "real-juice", "dark-fantasy"}
# USDA's 104 kcal is a lean survey recipe and neither Indian source has the dish.
DROPPED |= {"chicken-biryani"}
EXTRA = "rusk|Rusk|F2707705|piece:10 g:100|H|toast rusk;milk rusk"

groups, group = [], None
lines = spec["ROWS"].strip().splitlines()
lines.insert(lines.index("## Drinks") - 1, EXTRA)
for line in lines:
    if not line.strip():
        continue
    if line.startswith("## "):
        group = (line[3:], [])
        groups.append(group)
        continue
    fid, name, ref, portions, conf, aliases = line.split("|")
    if fid in DROPPED:
        continue
    if ref.startswith("O?"):
        ref = "O" + OFF_ID[fid]
    kind, rid = ref[0], ref[1:]
    if kind in "FS":
        kcal, desc = usda[ref]
        source = ("USDA FNDDS " if kind == "F" else "USDA SR ") + rid
    elif kind == "I":
        kcal, desc = ifct[rid]
        source = "IFCT 2017 " + rid
    elif kind == "N":
        kcal, desc = indb[rid]
        source = "INDB " + rid
    else:
        kcal, desc = off[rid]["kcal"], off[rid]["name"]
        source = "Open Food Facts " + rid
    assert kcal is not None, (fid, ref)
    kcal = round(float(kcal), 1)
    kcal = int(kcal) if kcal == int(kcal) else kcal
    ps = []
    for p in portions.split():
        unit, g = p.split(":")
        nums = [float(x) if "." in x else int(x) for x in g.split("/")]
        ps.append((unit, nums[0] if len(nums) == 1 else nums))
    group[1].append(dict(id=fid, name=name, kcal=kcal, source=source, desc=re.sub(r"\s+", " ", str(desc)).strip(),
                         portions=ps, conf=conf, aliases=[a for a in aliases.split(";") if a]))

# The id's words ("roti", "rice") are the plain name; add them where no food already claims them.
def plain(s):
    return " ".join(re.sub(r"[^\w\u0900-\u097f]+", " ", s.lower()).split())
taken = {plain(n) for _, fs in groups for f in fs for n in [f["name"], *f["aliases"]]}
for _, fs in groups:
    for f in fs:
        word = f["id"].replace("-", " ")
        if word not in taken:
            f["aliases"].insert(0, word)
            taken.add(word)

def q(s):
    return "'" + s.replace("\\", "\\\\").replace("'", "\\'") + "'"
def key(k):
    return k if re.fullmatch(r"[a-z]+", k) else q(k)

out = ["/**",
 " * The food table: energy per 100 g and what household measures weigh.",
 " * Every value comes from the dataset record named in `source`; where each group came from, and how",
 " * sure the measures are, is in docs/design/food-table-sources.md. Do not add a value that cannot",
 " * be traced to a record.",
 " */",
 "import type { Food } from './foods';", "", "// prettier-ignore", "export const FOODS: readonly Food[] = ["]
for gname, foods in groups:
    out.append(f"  // {gname}")
    for f in foods:
        ps = ", ".join(f"{u}: {g if not isinstance(g, list) else '[' + ', '.join(map(str, g)) + ']'}" for u, g in f["portions"])
        al = ", ".join(q(a) for a in f["aliases"])
        out.append(f"  {{ id: {q(f['id'])}, name: {q(f['name'])}, kcal: {f['kcal']}, source: {q(f['source'])}, portions: {{ {ps} }}, aliases: [{al}] }},")
out.append("];")
open(repo + "/app/src/features/health/foodTable.ts", "w", encoding="utf-8", newline="\n").write("\n".join(out) + "\n")

allf = [f for _, fs in groups for f in fs]
from collections import Counter
src = Counter(f["source"].rsplit(" ", 1)[0] for f in allf)
conf = Counter(f["conf"] for f in allf)
print(len(allf), dict(src), dict(conf))

def measures(f):
    return ", ".join(f"{u} {g if not isinstance(g, list) else '/'.join(map(str, g))}" for u, g in f["portions"])
doc = []
for gname, foods in groups:
    c = Counter(f["source"].rsplit(" ", 1)[0] for f in foods)
    doc += ["", f"## {gname}", "",
            "Values from: " + ", ".join(f"{k} ({n})" for k, n in c.most_common()) + ".", "",
            "| Food | kcal/100 g | Record | What the record is called | Grams per measure | Grams confidence |",
            "| --- | --- | --- | --- | --- | --- |"]
    for f in foods:
        word = {"H": "high", "M": "medium", "L": "low"}[f["conf"]]
        doc.append(f"| {f['name']} | {f['kcal']} | {f['source']} | {f['desc'].replace('|', '/')[:90]} | {measures(f)} | {word} |")
open(work + "/doc_tables.md", "w", encoding="utf-8", newline="\n").write("\n".join(doc) + "\n")
