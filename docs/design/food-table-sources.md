# Food table sources

The app works out calories as `grams × kcal per 100 g` from `app/src/features/health/foodTable.ts`
(246 foods). This page says where every value came from and how far to trust it. The table is built
by `scripts/food-table/generate.py`, which reads each value from the downloaded dataset by record ID;
nothing is typed from memory. Reviewed for cooked dishes on 2026-12-13 (Task 8e).

## Which source a food uses

| Food | Source |
| --- | --- |
| Cooked dishes and prepared Indian food | INDB, or IFCT where it has the dish (boiled egg, omelette) |
| Raw ingredients, fruit, plain milk | IFCT 2017 |
| Bought ready (bread, bakery, fast food, condiments, soft drinks), plain boiled food, and dishes the Indian sources lack | USDA FoodData Central |
| Packaged Indian products | Open Food Facts |

The first rule has a condition: **the INDB record must describe an ordinary preparation.** Where it
does not, the other source is kept, and the reason is listed under
[Where INDB was not used](#where-indb-was-not-used).

This replaces the earlier order (IFCT, then USDA, then INDB), which was wrong for cooked and
restaurant-style dishes: it gave chicken biryani 104 and upma 87 kcal per 100 g.

| Source | Rows | What it is |
| --- | --- | --- |
| INDB | 95 | Indian Nutrient Databank: cooked Indian recipes computed mainly from IFCT ingredient values (github.com/lindsayjaacks/Indian-Nutrient-Databank-INDB-). |
| USDA FoodData Central | 78 | FNDDS 2021-2023 (public domain). Its portion weights are also used for household measures. |
| IFCT 2017 | 44 | Indian Food Composition Tables, ICMR-NIN (2017), via the npm package `@ifct2017/compositions` 2.0.9. Energy is published in kJ; kcal = kJ / 4.184. |
| Open Food Facts | 29 | Crowd-sourced label data for packaged Indian products (ODbL). The record is the product barcode. |

**INDB licence:** its repository has no licence file. That is fine for personal use; check before
sharing the app.

## How INDB computes, and why that matters

INDB adds up the raw ingredients of a textbook recipe and divides by their raw weight
(`INDB.do` in its repository). It does not allow for water that boils off or soaks in, or for
frying oil left in the pan. So per 100 g of the food on your plate:

- **Deep-fried dishes come out far too high**, because all the frying oil is counted as eaten.
- **Long-simmered and watery dishes come out too low**, because water that boils away is counted.
- Dishes cooked in a pan usually lose some water, so the real value is a little higher.

## Rows changed by more than 15% (Task 8e)

kcal per 100 g.

| Food | Old | Old record | New | New record | Change |
| --- | --- | --- | --- | --- | --- |
| Upma | 87 | USDA FNDDS 2709128 | 147.9 | INDB BFP039 | +70% |
| Veg biryani | 109 | USDA FNDDS 2708985 | 174.6 | INDB ASC123 | +60% |
| Nimbu pani (sweet) | 46 | USDA FNDDS 2710570 | 20.8 | INDB ASC008 | -55% |
| Barfi | 284 | USDA FNDDS 2705700 | 408.3 | INDB ASC335 | +44% |
| Mutton biryani | 145 | USDA FNDDS 2706490 | 190.8 | INDB ASC122 | +32% |
| Dal (cooked, tadka) | 145 | USDA FNDDS 2707427 | 111.2 | INDB OSR144 | -23% |
| Chicken curry | 107 | USDA FNDDS 2706437 | 129.2 | INDB ASC240 | +21% |
| Egg bhurji | 192 | USDA FNDDS 2707200 | 156 | INDB ASC059 | -19% |
| Fish curry | 93 | USDA FNDDS 2706460 | 111.1 | INDB ASC246 | +19% |
| Hot and sour soup | 39 | USDA FNDDS 2707136 | 31.5 | INDB ASC092 | -19% |
| Veg pulao | 137 | USDA FNDDS 2709077 | 113 | INDB ASC115 | -18% |
| Fried egg | 192 | USDA FNDDS 2707158 | 223.7 | INDB ASC057 | +17% |

**Removed:** chicken biryani (was 104, USDA FNDDS 2706538). Neither Indian source has it. USDA's
recipe is a lean survey dish (2 g fat per 100 g, skinless rotisserie chicken, a little butter), far
from a home or restaurant biryani, so the AI's estimate is used and labelled "andaza (AI)".

**Added:** dal makhani (103.1, INDB ASC160) and pav bhaji (96.5, INDB OSR112). See the flags below.

**Moved to INDB with a change of 15% or less:** chawal 129 → 117.2, paratha 326 → 298.3, naan
311 → 286.4, sambar 86 → 96.9, idli 128 → 137.5, masala dosa 184 → 164.6, egg sandwich 260 → 286.4,
hot chocolate 91 → 90.

## Values to doubt

Cooked dishes under about 110 kcal that are normally made with oil, ghee or butter:

| Food | kcal/100 g | Why it is low, and what to expect |
| --- | --- | --- |
| Pav bhaji | 96.5 | The recipe's four cups of water are counted in full. The plate weight (581 g, INDB's serving) includes the same water, so **one plate = 561 kcal is reasonable**; per 100 g or per katori it is low. It includes the pav. |
| Dal makhani | 103.1 | Record "Moti mahal dal": whole urad, rajma, curd, a little cream, 1 tbsp fat. Restaurant versions with more butter and cream are likely well above this. |
| Sambar | 96.9 | Thin by nature, with little oil. Believable. |
| Aloo sabzi | 89.6 | 2 tsp oil in the recipe. A home sabzi with more oil is higher. |
| Sarson ka saag | 87.8 | Raw leaf weight; they shrink a lot when cooked. Likely low. |
| Mix veg sabzi | 86 | USDA "Vegetable curry", with very little oil. INDB has no matching dish. Likely low. |
| Mushroom matar | 70.8 | Watery vegetables, raw weight. Likely low. |
| Baingan bharta | 65.1 | Raw brinjal weight; it loses much water on the flame. Likely low. |
| Patta gobhi matar | 63.9 | 1 tsp fat in the recipe, raw weight. Likely low. |

Also uncertain:

- **Dal** 111.2 is INDB's panchmel dal (all five common dals with a ghee tadka). Thin home dal is
  lower, thick dal higher. INDB's single-dal recipes (50 to 62) are mostly water and were not used.
- **Veg pulao** 113 is slightly below plain rice (117.2): the recipe has 1 tbsp fat and many
  vegetables. An oily pulao is higher.
- **Nimbu pani** 20.8 assumes a home glass with ice and about 3 tbsp sugar for two or three glasses.
  A sweeter or bottled one is nearer the old 46.
- **Kheer** 108 (USDA) is low for kheer made with thickened milk, and **tomato soup** 19 is low if
  butter or cream goes in.
- **Kadai paneer** 108 and **palak paneer** 101 are light for restaurant versions.
- **Fried egg** 223.7 and **egg sandwich** 286.4 count all their butter; the sandwich piece (180 g)
  is large, about 515 kcal.
- **Methi thepla** 346.2 (unchanged) is probably high: its INDB recipe lists no water.
- **Mutton and veg biryani** are INDB recipes with no water listed. The values are in the usual
  range, but the cooked weight is not known.

## Where INDB was not used

| Food | Kept | INDB says | Why |
| --- | --- | --- | --- |
| Roti | USDA 299 | 202 | 202 is per 100 g of dough; a roti loses water on the tawa. |
| Puri, fish fry, medu vada | USDA | 659 to 745 | Frying oil counted (69 to 78 g fat per 100 g). |
| Samosa | USDA 310 | 443 to 577 | Frying oil counted. |
| Spring roll, veg burger | USDA | 520 to 624 | Frying oil counted (51 to 65 g fat per 100 g). |
| Plain dosa | USDA 210 | 381 | The recipe lists no water, so this is nearly dry rice and dal. |
| Palak paneer | USDA 101 | 78 | Little paneer and fat; USDA is nearer a restaurant plate. |
| Rice kheer | USDA 108 | 75 | The milk is not thickened. |
| Khichdi | USDA 150 | 57 plain, 143 vegetable | The plain one is flooded; the other is a curd and spinach recipe. |
| Oats porridge | USDA 116 | 73 | Much thinner than usual. |
| Chai | USDA 51 | 16 | Mostly water; Indian chai has far more milk. |
| Coffee with milk | USDA 43 | 23 | A different drink (instant coffee with sugar). |
| Veg fried rice | USDA 174 | 121 | INDB's recipe has egg in it. |
| Cheese pizza | USDA 266 | 249 | A restaurant pizza has much more cheese. |
| Vegetable and tomato soup | USDA | 55 and 80 | One lists no water; the other's fat and energy do not add up. |
| Dal makhani | INDB ASC160 103.1 | OSR139 "Dal makhani" 74 | OSR139 counts four cups of water that mostly boil away. |

## The check on cooked dishes

`app/__tests__/food-table-review.test.ts` puts every food either in one kind of cooked dish or in a
list of foods that are not dishes, and checks each dish against these limits (kcal per 100 g). The
limits were set from the values above: low enough to allow the watery recipes that are kept, high
enough to catch frying oil counted as eaten and lean recipes such as the old upma and biryani. They
catch gross errors, not small ones.

| Kind | Limits | Kind | Limits |
| --- | --- | --- | --- |
| Breads | 140 to 420 | Sandwiches and snacks | 90 to 360 |
| Rice dishes | 105 to 200 | Halwa and kheer | 100 to 250 |
| Dal and pulse curries | 100 to 185 | Ladoo and barfi | 350 to 500 |
| Sambar and rasam | 20 to 100 | Bakery | 220 to 500 |
| Vegetable sabzi | 60 to 230 | Chutney and pickle | 70 to 280 |
| Paneer dishes | 100 to 200 | Soups | 15 to 60 |
| Egg, meat and fish | 100 to 280 | Made drinks | 15 to 110 |
| Breakfast dishes | 120 to 280 | Raita | 50 to 100 |
| Porridge | 80 to 130 | | |

## Grams per measure: confidence

Small and large are two thirds and four thirds of the medium weight unless three weights are listed
(`small/medium/large`). `g 100` and `ml 100` are unit entries, not portions.

- **High**: a weight published for that food (USDA portion weight or an INDB serving size), for a
  well-defined piece or cup.
- **Medium**: a published weight for a similar measure (for example a US cup taken as a bowl), or a
  usual pack size.
- **Low**: an estimate of a household measure with no published weight. Change the grams in the
  preview if yours differs.

`katori` is a small steel bowl of about 150 ml. Katoris and plates differ from home to home, so this
is the largest source of error: weighing your own katori and roti once is worth more than any table.

## Known limits

- Recipes vary. A table value is one typical recipe; a home or dhaba version can easily differ by a
  quarter or more, mostly because of oil and ghee.
- INDB's sweet lassi (36 kcal/100 g) is too thin to be believed; "lassi" uses the Amul lassi label.
- A bare "biryani" means veg biryani, "biscuit" means Parle-G, "chicken" means chicken curry and
  "lassi" means Amul lassi. The preview names the food it used, so this can be seen and changed.
  A name written as "biryani (chicken)" also reads as veg biryani.
- "Coffee" is an unsweetened latte; add sugar as its own item. "Chai" is milk tea with sugar.
- Open Food Facts values were used only where the label's energy matched its own protein, carbs
  and fat, and a second entry or several scans supported it. Recipes and pack sizes change; the
  packet in your hand wins.

## Not in the table (the AI's andaza is used, and says so)

No believable value was found for:

- **Chicken biryani:** see above.
- **Gulab jamun, pakora, kadhi:** INDB counts the whole pan of frying oil (240 to 480 ml), giving
  403 to 718. USDA has no gulab jamun or kadhi; its "Pakora" (125, mostly water) is far too lean
  for a deep-fried fritter.
- **Jalebi, vada pav:** in neither INDB nor USDA.
- Rasgulla, kachori, bhel puri, golgappa / pani puri, cutlet, uttapam, Krackjack, NutriChoice
  Digestive, Soan papdi, Amul cheese slice, Amul Gold milk, Nestle Munch, Dark Fantasy, Real juice.

## Rebuilding and adding a food

`scripts/food-table/README.md` says how to rebuild the table. Add a row only with a record that can
be named in `source`, and put a new cooked dish in its kind in the range test.

## Roti, paratha and bread

Values from: INDB (9), USDA FNDDS (7).

| Food | kcal/100 g | Record | What the record is called | Grams per measure | Grams confidence |
| --- | --- | --- | --- | --- | --- |
| Roti (chapati) | 299 | USDA FNDDS 2707713 | Bread, chappatti or roti | piece 27/40/52, g 100 | high |
| Paratha (plain) | 298.3 | INDB ASC097 | Plain parantha/paratha | piece 70 | high |
| Aloo paratha | 205 | INDB ASC098 | Potato parantha/paratha (Aloo ka parantha/paratha) | piece 100 | medium |
| Paneer paratha | 263 | INDB ASC105 | Paneer parantha/paratha | piece 90 | medium |
| Methi paratha | 148.4 | INDB BFP110 | Methi parantha/paratha | piece 80 | low |
| Gobhi paratha | 178.1 | INDB ASC100 | Cauliflower parantha/paratha (Phoolgobhi ka parantha/paratha) | piece 100 | low |
| Mooli paratha | 183.5 | INDB ASC099 | Radish parantha/paratha (Mooli ka parantha/paratha) | piece 100 | low |
| Puri | 409 | USDA FNDDS 2707714 | Bread, puri | piece 36 | high |
| Naan | 286.4 | INDB ASC142 | Naan | piece 90 | medium |
| Methi thepla | 346.2 | INDB OSR104 | Methi thepla | piece 40 | medium |
| Makki ki roti | 264 | INDB ASC150 | Makki ki roti | piece 85 | medium |
| Bread (white slice) | 267 | USDA FNDDS 2707598 | Bread, white | slice 30 | medium |
| Toast (white bread) | 293 | USDA FNDDS 2707599 | Bread, white, toasted | slice 27 | medium |
| Brown bread (whole wheat slice) | 254 | USDA FNDDS 2707709 | Bread, whole wheat | slice 36 | high |
| Pav (soft roll) | 279 | USDA FNDDS 2707654 | Roll, white, soft | piece 40 | low |
| Croissant | 406 | USDA FNDDS 2707678 | Croissant | piece 57 | high |

## Rice and rice dishes

Values from: INDB (7), USDA FNDDS (4).

| Food | kcal/100 g | Record | What the record is called | Grams per measure | Grams confidence |
| --- | --- | --- | --- | --- | --- |
| Chawal (cooked rice) | 117.2 | INDB ASC113 | Boiled rice (Uble chawal) | plate 180/250/300, katori 100, bowl 163, g 100 | medium |
| Brown rice (cooked) | 123 | USDA FNDDS 2708414 | Rice, brown, cooked, no added fat | plate 250, katori 100, bowl 195 | medium |
| Jeera rice | 135.2 | INDB BFP134 | Cumin pulao (Jeera/Zeera pulao) | plate 250, katori 100, bowl 163 | medium |
| Veg pulao | 113 | INDB ASC115 | Mixed vegetable pulao | plate 250, katori 110, bowl 206 | medium |
| Matar pulao | 108.9 | INDB BFP136 | Peas pulao (Matar pulao) | plate 250, katori 110 | low |
| Veg biryani | 174.6 | INDB ASC123 | Vegetable biryani/biriyani | plate 245, katori 110, bowl 172 | high |
| Mutton biryani | 190.8 | INDB ASC122 | Mutton biryani/biriyani | plate 245, katori 130, bowl 196 | high |
| Veg fried rice | 174 | USDA FNDDS 2708951 | Rice, fried, meatless | plate 200, katori 110, bowl 166 | high |
| Chicken fried rice | 173 | USDA FNDDS 2708953 | Rice, fried, with chicken | plate 200, bowl 198 | high |
| Lemon rice | 176.3 | INDB ASC124 | Lemon rice (Pulihora, Elumichai sadam, Chitranna) | plate 250, katori 110 | medium |
| Khichdi | 150 | USDA FNDDS 2709029 | Rice, white, with lentils, NS as to fat | katori 150, bowl 207, plate 250 | medium |

## Dal, legumes and curries of pulses

Values from: INDB (9), USDA FNDDS (3).

| Food | kcal/100 g | Record | What the record is called | Grams per measure | Grams confidence |
| --- | --- | --- | --- | --- | --- |
| Dal (cooked, tadka) | 111.2 | INDB OSR144 | Panchmel dal | katori 150, bowl 240, cup 150 | medium |
| Dal makhani | 103.1 | INDB ASC160 | Moti mahal dal (Urad rajmah mix dal) | katori 150, bowl 287 | medium |
| Rajma | 143.7 | INDB ASC165 | Kidney bean curry (Rajmah curry) | katori 150, bowl 240, plate 250 | medium |
| Chole | 163.4 | INDB ASC162 | Chickpeas curry (Safed channa curry) | katori 150, bowl 240, plate 200 | medium |
| Kala chana curry | 140.7 | INDB ASC161 | Black channa curry/Bengal gram curry (Kale chane ki curry) | katori 150, bowl 240 | medium |
| Lobia curry | 149 | INDB ASC163 | Lobia curry | katori 150, bowl 240 | medium |
| Soybean curry | 163.3 | INDB ASC164 | Soyabean curry | katori 150, bowl 240 | medium |
| Sambar | 96.9 | INDB ASC167 | Sambar | katori 150, bowl 248 | high |
| Rasam | 26.7 | INDB BFP176 | Rasam with tamarind (Puli rasam/ Chintapandu rasam/ Charu/Saaru) | katori 150, bowl 250, glass 200 | low |
| Boiled chana | 163 | USDA FNDDS 2707416 | Chickpeas, from dried, no added fat | katori 110, bowl 180, g 100 | high |
| Boiled moong | 156 | USDA FNDDS 2707389 | Mung beans, cooked | katori 115, bowl 185 | high |
| Moong sprouts | 30 | USDA FNDDS 2709764 | Sprouts, NFS | katori 40, bowl 60 | medium |

## Sabzi

Values from: INDB (17), USDA FNDDS (2).

| Food | kcal/100 g | Record | What the record is called | Grams per measure | Grams confidence |
| --- | --- | --- | --- | --- | --- |
| Mix veg sabzi | 86 | USDA FNDDS 2710067 | Vegetable curry | katori 150, bowl 240, plate 200 | medium |
| Aloo sabzi | 89.6 | INDB BFP239 | Potato curry (Aloo ki sabzi) | katori 150, bowl 200 | medium |
| Aloo gobhi | 106.2 | INDB ASC171 | Potato cauliflower (Aloo gobhi) | katori 100/120/150, bowl 176 | medium |
| Aloo matar | 100.9 | INDB ASC190 | Pea potato curry (Aloo matar) | katori 150, bowl 240 | medium |
| Jeera aloo (dry) | 103.1 | INDB ASC178 | Dry potato (Sookhe aloo) | katori 100, plate 150 | low |
| Aloo methi | 135.1 | INDB ASC175 | Potato fenugreek (Aloo methi) | katori 100, bowl 170 | low |
| Aloo shimla mirch | 125.5 | INDB ASC172 | Potato capsicum (Shimla mirch aloo) | katori 100, bowl 170 | low |
| Bhindi sabzi | 110.8 | INDB BFP269 | Okra/Lady's fingers fry (Bhindi sabzi/sabji/subji) | katori 100, bowl 166, plate 150 | medium |
| Baingan bharta | 65.1 | INDB ASC177 | Brinjal bhartha (Baingan ka bhartha) | katori 150, bowl 240 | medium |
| Patta gobhi matar | 63.9 | INDB ASC173 | Cabbage and peas (Pattagobhi aur matar) | katori 100, bowl 170 | low |
| Sarson ka saag | 87.8 | INDB ASC217 | Sarson ka saag | katori 150, bowl 240 | medium |
| Mushroom matar | 70.8 | INDB BFP205 | Mushroom matar | katori 150, bowl 240 | low |
| Matar paneer | 134.8 | INDB ASC191 | Pea paneer curry (Matar paneer) | katori 150, bowl 240, plate 250 | medium |
| Palak paneer | 101 | USDA FNDDS 2709631 | Palak Paneer | katori 150, bowl 200, plate 250 | medium |
| Shahi paneer | 156.5 | INDB ASC221 | Shahi paneer | katori 150, bowl 240 | medium |
| Paneer butter masala | 145.6 | INDB ASC222 | Paneer in butter sauce | katori 150, bowl 240 | medium |
| Kadai paneer | 108 | INDB ASC226 | Kadhai Paneer | katori 150, bowl 240 | medium |
| Paneer sabzi | 176.5 | INDB ASC195 | Paneer curry | katori 150, bowl 240 | medium |
| Stuffed karela | 217.6 | INDB BFP604 | Stuffed bittergourd (dry) (Bharwa karela) | piece 50, katori 100 | low |

## Milk, curd and dairy

Values from: USDA FNDDS (7), IFCT 2017 (4), INDB (3).

| Food | kcal/100 g | Record | What the record is called | Grams per measure | Grams confidence |
| --- | --- | --- | --- | --- | --- |
| Milk (cow) | 73 | IFCT 2017 L002 | Milk, whole, Cow | glass 200/250/300, cup 150, ml 100 | medium |
| Milk (buffalo) | 107 | IFCT 2017 L001 | Milk, whole, Buffalo | glass 250, cup 150, ml 100 | medium |
| Dahi (curd) | 78 | USDA FNDDS 2705418 | Yogurt, whole milk, plain | katori 150, bowl 245, cup 150, g 100 | medium |
| Chaas / salted lassi | 18.8 | INDB ASC022 | Lassi (salted) | glass 200/250/300 | low |
| Paneer | 258 | IFCT 2017 L003 | Paneer | katori 150, piece 20, g 100 | medium |
| Khoa (mawa) | 316 | IFCT 2017 L004 | Khoa | tbsp 15, katori 100, g 100 | low |
| Cheese slice | 409 | USDA FNDDS 2705709 | Cheese, Cheddar | slice 21 | high |
| Butter | 743 | USDA FNDDS 2710154 | Butter, NFS | tsp 5, tbsp 14, g 100 | high |
| Ghee | 876 | USDA FNDDS 2710168 | Ghee, clarified butter | tsp 5, tbsp 14, g 100 | high |
| Cooking oil | 900 | USDA FNDDS 2710180 | Vegetable oil, NFS | tsp 5, tbsp 14 | high |
| Cream (heavy) | 343 | USDA FNDDS 2705597 | Cream, heavy | tbsp 15 | high |
| Condensed milk | 321 | USDA FNDDS 2705402 | Milk, condensed, sweetened | tbsp 19 | high |
| Cucumber raita | 59.1 | INDB ASC273 | Cucumber raita (Kheere ka raita) | katori 150, bowl 240 | medium |
| Curd rice | 195.7 | INDB ASC126 | Curd rice (Dahi bhaat/Dahi chawal/ Perugu annam/Daddojanam/Thayir saadam) | katori 150, bowl 216, plate 250 | medium |

## Egg, chicken, mutton and fish

Values from: INDB (14), USDA FNDDS (4), IFCT 2017 (3).

| Food | kcal/100 g | Record | What the record is called | Grams per measure | Grams confidence |
| --- | --- | --- | --- | --- | --- |
| Boiled egg | 148 | IFCT 2017 M004 | Egg, poultry, whole, boiled | piece 50 | high |
| Egg white (boiled) | 53 | IFCT 2017 M005 | Egg, poultry, white, boiled | piece 33 | medium |
| Omelette (2 egg) | 170 | IFCT 2017 M007 | Egg, poultry, omlet | piece 100 | medium |
| Egg bhurji | 156 | INDB ASC059 | Scrambled egg (Ande ki bhurji) | katori 100, plate 135 | medium |
| Fried egg | 223.7 | INDB ASC057 | Fried Egg | piece 55 | high |
| Egg curry | 117.5 | INDB BFP240 | Egg curry (Anda curry) | katori 150, bowl 240 | medium |
| Chicken curry | 129.2 | INDB ASC240 | Chicken curry | katori 150, bowl 240, plate 250 | high |
| Butter chicken | 137 | INDB ASC242 | Butter chicken | katori 150, bowl 240 | medium |
| Chicken korma | 148 | INDB BFP222 | Chicken korma | katori 150, bowl 240 | medium |
| Chilli chicken | 198.8 | INDB ASC244 | Chilli chicken | katori 150, plate 250 | medium |
| Tandoori chicken | 145.2 | INDB ASC241 | Tandoori chicken | piece 100, plate 250 | low |
| Chicken breast (roasted) | 144 | USDA FNDDS 2705964 | Chicken breast, rotisserie, skin not eaten | piece 120, g 100 | high |
| Fried chicken | 251 | USDA FNDDS 2705949 | Chicken, NS as to part, fried, coated, skin / coating eaten | piece 85 | high |
| Fish curry | 111.1 | INDB ASC246 | Fish curry (Machli curry) | katori 150, bowl 240, plate 250 | high |
| Fish fry | 269 | USDA FNDDS 2706227 | Fish, NS as to type, fried | piece 90, g 100 | high |
| Prawn curry | 109.5 | INDB BFP230 | Prawn curry (with coconut) (Jhinga curry) | katori 150, bowl 240 | medium |
| Fried prawns | 218 | USDA FNDDS 2706364 | Shrimp, fried | piece 15, plate 100 | high |
| Mutton curry (rogan josh) | 139.6 | INDB ASC227 | Roghan josh | katori 150, bowl 240, plate 250 | medium |
| Mutton korma | 115.6 | INDB BFP194 | Mutton korma | katori 150, bowl 240 | medium |
| Keema matar | 133 | INDB ASC229 | Pea keema curry (Matar keema ki sabzi) | katori 150, bowl 240 | medium |
| Mutton seekh kebab | 133.9 | INDB BFP199 | Mutton seekh kebab | piece 40 | low |

## Breakfast and South Indian

Values from: INDB (16), USDA FNDDS (5).

| Food | kcal/100 g | Record | What the record is called | Grams per measure | Grams confidence |
| --- | --- | --- | --- | --- | --- |
| Idli | 137.5 | INDB ASC144 | Idli | piece 38, plate 152 | high |
| Dosa (plain) | 210 | USDA FNDDS 2708347 | Dosa, plain | piece 35/80/155 | high |
| Masala dosa | 164.6 | INDB ASC146 | Masala dosa | piece 113/267/350 | medium |
| Medu vada | 266 | USDA FNDDS 2709130 | Vada | piece 30, plate 90 | high |
| Upma | 147.9 | INDB BFP039 | Semolina upma (Suji/Rava upma) | bowl 170, katori 110, plate 200 | high |
| Semiya upma | 149.1 | INDB BFP040 | Vermicelli upma (Semiya/Seviyan upma) | bowl 170, katori 110, plate 200 | low |
| Poha | 180.5 | INDB BFP045 | Vegetable poha | plate 180, katori 100, bowl 150 | low |
| Besan chilla | 135.9 | INDB OSR100 | Gram flour chilla/cheela (Besan chilla/cheela) | piece 52 | medium |
| Moong dal chilla | 154.9 | INDB BFP046 | Moong dal stuffed cheela/chilla (Moong dal ka cheela/chilla) | piece 100 | low |
| Dhokla | 216.5 | INDB ASC474 | Dhokla | piece 40, plate 160 | medium |
| Sabudana khichdi | 187.2 | INDB OSR099 | Sago khitchdi/khichri (Sabudana khitchdi/khichri) | katori 150, bowl 200, plate 200 | low |
| Oats porridge (with milk) | 116 | USDA FNDDS 2708383 | Oatmeal, regular or quick, made with milk, no added fat | bowl 240, katori 150, cup 240 | high |
| Cornflakes with milk | 117.3 | INDB ASC051 | Cornflakes with milk | bowl 250 | low |
| Cornflakes (dry) | 365 | USDA FNDDS 2708453 | Cereal, corn flakes, plain | bowl 30, cup 30, g 100 | high |
| Meetha daliya | 81.6 | INDB ASC047 | Cracked wheat porridge (Meetha daliya) | bowl 250, katori 150 | low |
| Veg sandwich | 150.7 | INDB BFP455 | Tomato and cucumber sandwich (Tamatar aur kheere ka sandwich) | piece 120 | low |
| Grilled cheese sandwich | 343 | USDA FNDDS 2705801 | Grilled cheese sandwich, NFS | piece 116 | high |
| Egg sandwich | 286 | INDB ASC024 | Egg sandwich (Ande ka sandwich) | piece 180 | high |
| Chicken sandwich | 253.3 | INDB ASC028 | Chicken sandwich | piece 150 | low |
| Coconut chutney | 265.9 | INDB ASC386 | Coconut chutney (Nariyal ki chutney) | tbsp 16, katori 75 | medium |
| Green chutney | 79.4 | INDB OSR098 | Green chutney | tbsp 15, katori 75 | medium |

## Snacks and fast food

Values from: USDA FNDDS (14), IFCT 2017 (7), INDB (3).

| Food | kcal/100 g | Record | What the record is called | Grams per measure | Grams confidence |
| --- | --- | --- | --- | --- | --- |
| Samosa | 310 | USDA FNDDS 2708730 | Samosa | piece 100, plate 200 | high |
| Papad (roasted) | 371 | USDA FNDDS 2707429 | Papad, grilled or broiled | piece 9 | high |
| French fries | 312 | USDA FNDDS 2709461 | Potato, french fries, fast food | plate 100, packet 70 | medium |
| Potato chips | 532 | USDA FNDDS 2709421 | Potato chips, NFS | packet 28, g 100 | medium |
| Popcorn | 498 | USDA FNDDS 2708221 | Popcorn, popped in oil, no butter added | bowl 30, cup 11 | medium |
| Cheese pizza | 266 | USDA FNDDS 2708614 | Pizza, cheese, from restaurant or fast food, NS as to type of crust | slice 110, piece 110 | high |
| Veg burger | 224 | USDA FNDDS 2707481 | Veggie burger, on bun | piece 160 | high |
| Cheeseburger | 296 | USDA FNDDS 2706888 | Cheeseburger, NFS | piece 165 | high |
| Chicken burger | 234 | USDA FNDDS 2707018 | Turkey or chicken burger, on white bun | piece 145 | high |
| Momos (steamed) | 113 | USDA FNDDS 2708708 | Wonton, dumpling or pot sticker, steamed | piece 25, plate 150 | medium |
| Veg spring roll | 270 | USDA FNDDS 2708700 | Egg roll, meatless | piece 64, plate 128 | high |
| Veg chowmein | 129.7 | INDB ASC134 | Vegetable chowmein | plate 250, bowl 220 | medium |
| Chicken chowmein | 151.3 | INDB ASC135 | Chicken chowmein | plate 250, bowl 220 | medium |
| Pav bhaji | 96.5 | INDB OSR112 | Pav bhaji | plate 581, katori 150 | medium |
| Pasta (tomato sauce) | 106 | USDA FNDDS 2708831 | Pasta with tomato-based sauce, home recipe | plate 250, bowl 250 | low |
| Nachos with cheese | 266 | USDA FNDDS 2708577 | Nachos, cheese only | plate 135 | high |
| Roasted peanuts | 599 | USDA FNDDS 2707515 | Peanuts, roasted, salted | katori 90, tbsp 9, g 100 | medium |
| Almonds | 609 | IFCT 2017 H001 | Almond | piece 1.2, katori 90, g 100 | high |
| Cashews | 583 | IFCT 2017 H005 | Cashew nut | piece 1.5, katori 80, g 100 | high |
| Pistachios | 539 | IFCT 2017 H018 | Pistachio nuts | piece 0.7, katori 80, g 100 | low |
| Walnuts | 671 | IFCT 2017 H021 | Walnut | piece 4, katori 60, g 100 | low |
| Raisins | 306 | IFCT 2017 E057 | Raisins, dried, black | tbsp 10, katori 90 | medium |
| Dates | 320 | IFCT 2017 E017 | Dates, dry, pale brown | piece 8 | high |
| Fresh coconut | 409 | IFCT 2017 H007 | Coconut, kernel, fresh | piece 25, katori 50 | low |

## Sweets, bakery and condiments

Values from: USDA FNDDS (14), INDB (7), IFCT 2017 (1), Open Food Facts (1).

| Food | kcal/100 g | Record | What the record is called | Grams per measure | Grams confidence |
| --- | --- | --- | --- | --- | --- |
| Ladoo | 411 | USDA FNDDS 2710351 | Ladoo, round ball | piece 60 | high |
| Besan ladoo | 476.9 | INDB ASC343 | Gram flour ladoo (Besan ladoo) | piece 35 | medium |
| Barfi | 408.3 | INDB ASC335 | Plain burfi (Burfi) | piece 45 | high |
| Kaju katli | 421.7 | INDB ASC339 | Cashewnut burfi (Kaju burfi/Kaju katli) | piece 20 | low |
| Suji halwa | 225.6 | INDB ASC293 | Semolina halwa (Suji ka halwa) | katori 100, bowl 160 | medium |
| Gajar halwa | 172.6 | INDB ASC295 | Carrot halwa (Gajar ka halwa) | katori 100, bowl 168 | medium |
| Rice kheer | 108 | USDA FNDDS 2705685 | Pudding, rice | katori 150, bowl 260 | high |
| Ice cream | 207 | USDA FNDDS 2705630 | Ice cream, vanilla | piece 66, katori 100, cup 135 | medium |
| Cake | 352 | USDA FNDDS 2707853 | Cake or cupcake, NFS | piece 30/65/100 | medium |
| Chocolate cake | 303 | USDA FNDDS 2707868 | Cake or cupcake, chocolate, no icing | piece 65 | high |
| Pastry (black forest) | 233.5 | INDB ASC431 | Black forest pastry | piece 80 | low |
| Chocolate chip cookie | 492 | USDA FNDDS 2707909 | Cookie, chocolate chip | piece 30 | high |
| Doughnut | 426 | USDA FNDDS 2708062 | Doughnut, NFS | piece 60 | medium |
| Milk chocolate | 535 | USDA FNDDS 2710328 | Chocolate candy | piece 10, packet 45, g 100 | medium |
| Sugar | 401 | USDA FNDDS 2710258 | Sugar, white, granulated or lump | tsp 4.2, tbsp 12.5 | high |
| Jaggery (gur) | 354 | IFCT 2017 I001 | Jaggery, cane | piece 10, tsp 4, tbsp 12 | low |
| Honey | 304 | USDA FNDDS 2710281 | Honey | tsp 7, tbsp 21 | medium |
| Jam | 285 | Open Food Facts 8901030831690 | kissan mixed fruit jam | tsp 7, tbsp 20 | medium |
| Peanut butter | 598 | USDA FNDDS 2707537 | Peanut butter | tbsp 16 | high |
| Mayonnaise | 680 | USDA FNDDS 2710204 | Mayonnaise, regular | tbsp 14 | high |
| Tomato ketchup | 109 | USDA FNDDS 2709733 | Ketchup | tbsp 17 | high |
| Mango pickle | 192.1 | INDB ASC507 | Mango pickle (Aam ka achaar) | tbsp 15, tsp 5 | medium |
| Rusk | 426 | USDA FNDDS 2707705 | Zwieback toast | piece 10, g 100 | high |

## Drinks

Values from: USDA FNDDS (15), INDB (10), IFCT 2017 (2).

| Food | kcal/100 g | Record | What the record is called | Grams per measure | Grams confidence |
| --- | --- | --- | --- | --- | --- |
| Chai (milk and sugar) | 51 | USDA FNDDS 2710506 | Tea, hot, with milk | cup 100/150/200, glass 200, ml 100 | medium |
| Black tea (no sugar) | 1 | USDA FNDDS 2710488 | Tea, hot, leaf, black | cup 150 | medium |
| Green tea | 1 | USDA FNDDS 2710490 | Tea, hot, leaf, green | cup 150 | medium |
| Black coffee (no sugar) | 1 | USDA FNDDS 2710375 | Coffee, brewed | cup 150 | medium |
| Coffee with milk (no sugar) | 43 | USDA FNDDS 2710386 | Coffee, Latte | cup 150, glass 240 | medium |
| Cold coffee | 82.8 | INDB BFP013 | Cold coffee (with cream) | glass 200/250/300 | medium |
| Hot chocolate | 90 | INDB BFP011 | Hot chocolate | cup 150, glass 248 | medium |
| Nimbu pani (sweet) | 20.8 | INDB ASC008 | Lemonade | glass 200/250/300 | low |
| Coconut water | 15 | IFCT 2017 K002 | Coconut Water | glass 200/250/300, ml 100 | medium |
| Sugarcane juice | 58 | IFCT 2017 I002 | Sugarcane, juice | glass 200/250/300, ml 100 | medium |
| Orange juice | 47 | USDA FNDDS 2709186 | Orange juice, 100%, NFS | glass 200/250/300, ml 100 | medium |
| Apple juice | 48 | USDA FNDDS 2709320 | Apple juice, 100% | glass 200/250/300, ml 100 | medium |
| Mango shake | 56.9 | INDB ASC017 | Mango milkshake (Aam milkshake) | glass 250/300/350 | medium |
| Banana shake | 65.3 | INDB ASC016 | Banana milkshake (Kele milkshake) | glass 250/300/350 | medium |
| Thandai | 101.2 | INDB OSR005 | Thandai | glass 200/250/300 | medium |
| Aam panna | 35.9 | INDB ASC005 | Raw mango drink (Aam panna) | glass 200/250/300 | medium |
| Jal jeera | 30.2 | INDB BFP024 | Jal jeera | glass 200/250/300 | low |
| Cola soft drink | 42 | USDA FNDDS 2710541 | Soft drink, cola | glass 250, ml 100 | medium |
| Lemon soft drink | 40 | USDA FNDDS 2710551 | Soft drink, fruit flavored, caffeine free | glass 250, ml 100 | medium |
| Energy drink | 43 | USDA FNDDS 2710756 | Energy Drink | glass 250, ml 100 | medium |
| Beer | 43 | USDA FNDDS 2710616 | Beer | glass 330, ml 100 | medium |
| Soy milk (sweetened) | 53 | USDA FNDDS 2705404 | Soy milk, sweetened | glass 250, cup 150 | medium |
| Vegetable soup | 27 | USDA FNDDS 2710113 | Soup, vegetable | bowl 245, cup 150 | high |
| Tomato soup | 19 | USDA FNDDS 2709757 | Soup, tomato | bowl 245, cup 150 | high |
| Hot and sour soup | 31.5 | INDB ASC092 | Hot and sour soup | bowl 245 | high |
| Sweet corn soup | 32.2 | INDB OSR133 | Sweet corn soup | bowl 245 | medium |
| Chicken noodle soup | 53 | USDA FNDDS 2709149 | Soup, chicken noodle | bowl 245 | high |

## Fruit

Values from: IFCT 2017 (21).

| Food | kcal/100 g | Record | What the record is called | Grams per measure | Grams confidence |
| --- | --- | --- | --- | --- | --- |
| Banana | 105 | IFCT 2017 E012 | Banana, ripe, robusta | piece 80/100/126, g 100 | medium |
| Apple | 62 | IFCT 2017 E001 | Apple, big | piece 120/165/200, g 100 | medium |
| Mango | 55 | IFCT 2017 E039 | Mango, ripe, kesar | piece 150/210/260, katori 100, bowl 165 | high |
| Orange | 37 | IFCT 2017 E047 | Orange, pulp | piece 100/130/154 | medium |
| Mosambi (sweet lime) | 27 | IFCT 2017 E034 | Lime, sweet, pulp | piece 150 | low |
| Papaya | 24 | IFCT 2017 E049 | Papaya, ripe | bowl 165, katori 110, piece 40 | high |
| Guava | 32 | IFCT 2017 E028 | Guava, white flesh | piece 60/100/150 | low |
| Grapes | 54 | IFCT 2017 E026 | Grapes, seedless, round, green | bowl 150, katori 100 | high |
| Watermelon | 20 | IFCT 2017 E065 | Water melon, dark green (sugar baby) | bowl 150, piece 280, katori 100 | medium |
| Muskmelon | 28 | IFCT 2017 E046 | Musk melon, yellow flesh | bowl 160, katori 100 | medium |
| Pomegranate | 55 | IFCT 2017 E055 | Pomegranate, maroon seeds | bowl 175, katori 100, piece 200 | medium |
| Pineapple | 43 | IFCT 2017 E053 | Pineapple | slice 56, bowl 165, piece 56 | high |
| Chikoo (sapota) | 73 | IFCT 2017 E060 | Sapota | piece 80 | low |
| Litchi | 54 | IFCT 2017 E035 | Litchi | piece 10 | high |
| Pear | 38 | IFCT 2017 E051 | Pear | piece 180 | high |
| Custard apple | 99 | IFCT 2017 E016 | Custard apple | piece 120 | low |
| Jamun | 56 | IFCT 2017 E031 | Jambu fruit, ripe | piece 8, katori 100 | low |
| Strawberry | 25 | IFCT 2017 E063 | Strawberry | piece 18, bowl 150 | high |
| Peach | 40 | IFCT 2017 E050 | Peach | piece 150 | high |
| Plum | 57 | IFCT 2017 E054 | Plum | piece 75 | high |
| Fig (fresh) | 82 | IFCT 2017 E020 | Fig | piece 50 | high |

## Salad vegetables and boiled sides

Values from: IFCT 2017 (6), USDA FNDDS (3).

| Food | kcal/100 g | Record | What the record is called | Grams per measure | Grams confidence |
| --- | --- | --- | --- | --- | --- |
| Cucumber | 20 | IFCT 2017 D043 | Cucumber, green, elongate | piece 200, katori 80, plate 120 | medium |
| Tomato | 20 | IFCT 2017 D076 | Tomato, ripe, local | piece 100, katori 100 | medium |
| Onion | 48 | IFCT 2017 G017 | Onion, big | piece 100, katori 80 | medium |
| Carrot | 33 | IFCT 2017 F002 | Carrot, orange | piece 60, katori 80 | high |
| Radish | 32 | IFCT 2017 F010 | Radish, elongate, white skin | piece 100, katori 80 | low |
| Beetroot | 36 | IFCT 2017 F001 | Beet root | piece 80, katori 80 | high |
| Boiled potato | 93 | USDA FNDDS 2709388 | Potato, boiled, from fresh, peel not eaten, no added fat | piece 60/100/170 | medium |
| Sweet potato (boiled) | 82 | USDA FNDDS 2709702 | Sweet potato, boiled, no added fat | piece 80/150/235 | high |
| Boiled corn (bhutta) | 86 | USDA FNDDS 2709910 | Corn, fresh, cooked, no added fat | piece 55/105/150, katori 110 | high |

## Packaged (Open Food Facts)

Values from: Open Food Facts (28).

| Food | kcal/100 g | Record | What the record is called | Grams per measure | Grams confidence |
| --- | --- | --- | --- | --- | --- |
| Parle-G biscuit | 454 | Open Food Facts 8901719101007 | Parle-g | piece 5.5, packet 55, g 100 | low |
| Marie biscuit (Britannia) | 447 | Open Food Facts 8901063162242 | Britannia Marie Gold | piece 5, g 100 | low |
| Good Day biscuit | 500 | Open Food Facts 8901063092822 | BRITANNIA Good day BUTTER COOKIES | piece 9, g 100 | low |
| Bourbon biscuit | 493.5 | Open Food Facts 8901063139350 | BRITANNIA bourbon 500g | piece 12, g 100 | low |
| Monaco biscuit | 492 | Open Food Facts 8901719135156 | PARLE MONACO | piece 4, g 100 | low |
| Hide & Seek biscuit | 474 | Open Food Facts 8901719130144 | Parle Hide & Seek Cookies | piece 8, g 100 | low |
| 50-50 biscuit | 487 | Open Food Facts 8901063016613 | Britannia 50 50 SWEET & SALTY | piece 5, g 100 | low |
| Oreo biscuit | 483 | Open Food Facts 0622201428501 | Oreo Original chocolate sandwich biscuits | piece 11, g 100 | low |
| Maggi masala noodles (dry weight) | 384.6 | Open Food Facts 8901058005608 | Maggi | packet 70, g 100 | medium |
| Yippee noodles (dry weight) | 459 | Open Food Facts 8901725005887 | Yippee Noodles | packet 65, g 100 | medium |
| Lays Magic Masala | 531 | Open Food Facts 8901491503020 | Lays India's Magic Masala | packet 28, g 100 | medium |
| Kurkure Masala Munch | 558 | Open Food Facts 8901491361026 | Kurkure Masala Munch | packet 28, g 100 | medium |
| Aloo bhujia (Haldiram's) | 562 | Open Food Facts 8904063218124 | Haldiram's ALOO BHUJIA | tbsp 8, katori 60, g 100 | medium |
| Moong dal namkeen | 476 | Open Food Facts 8904004403732 | Haldiram moong dal | tbsp 12, katori 80, g 100 | medium |
| Amul butter | 724 | Open Food Facts 8901262010016 | Amul Pasteurized Butter | tsp 5, tbsp 14, g 100 | medium |
| Toned milk (Amul Taaza) | 58.2 | Open Food Facts 8901262150064 | Amul Taaza 1ltr | glass 250, cup 150, ml 100 | medium |
| Amul Masti dahi | 65 | Open Food Facts 8901262200677 | amul masti dahi | katori 150, g 100 | medium |
| Amul lassi | 88.5 | Open Food Facts 8901262200189 | Amul Lassi 200ml | glass 200/250/300, packet 200, ml 100 | medium |
| Cadbury Dairy Milk | 537 | Open Food Facts 7622201102197 | Cadbury Dairy milk | piece 5, packet 25, g 100 | medium |
| KitKat | 518 | Open Food Facts 8901058868036 | KitKat | piece 10, packet 37, g 100 | medium |
| Cadbury 5 Star | 525 | Open Food Facts 7622201150419 | Cadbury 5 Star | packet 20, piece 20, g 100 | medium |
| Frooti | 62.9 | Open Food Facts 8902579103170 | Frooti | packet 160, glass 200, ml 100 | medium |
| Maaza | 63 | Open Food Facts 8901764092206 | Maaza | glass 250, packet 250, ml 100 | medium |
| Bournvita powder | 383 | Open Food Facts 8901233023724 | Cadbury Bournvita | tbsp 10, tsp 5 | medium |
| Horlicks powder | 377 | Open Food Facts 8901030976094 | Horlicks | tbsp 10, tsp 5 | medium |
| Saffola masala oats (dry weight) | 365.8 | Open Food Facts 8901088068734 | Saffola Masala Oats - Classic Masala | packet 40, g 100 | medium |
| Quaker oats (dry weight) | 407 | Open Food Facts 8901491103794 | Quaker Oats | tbsp 8, katori 60, g 100 | medium |
| Bingo Mad Angles | 526 | Open Food Facts 8901725013660 | bingo mad angles | packet 33, g 100 | medium |
