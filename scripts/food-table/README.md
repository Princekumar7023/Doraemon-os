# Food table generator

Builds `app/src/features/health/foodTable.ts`. `spec.py` lists each food, the dataset record it
takes its energy from and its household measures. Which source to use is decided in
`docs/design/food-table-sources.md`. Do not edit the table by hand.

The datasets are not in git. Put them in one folder, outside the repo:

| Path in the folder | From |
| --- | --- |
| `fndds/surveyDownload.json` | USDA FoodData Central, FNDDS 2021-2023 JSON |
| `sr/FoodData_Central_sr_legacy_food_json_2018-04.json` | USDA FoodData Central, SR Legacy JSON |
| `ifct/package/index.csv` | npm `@ifct2017/compositions` 2.0.9, unpacked |
| `indb/INDB.xlsx` | github.com/lindsayjaacks/Indian-Nutrient-Databank-INDB- |

`off_pick.json` here holds the Open Food Facts label values that were checked (ODbL).

```bash
pip install openpyxl
python -I scripts/food-table/generate.py <datasets folder> <any scratch folder> .
```

The scratch folder receives `doc_tables.md`, the per-food tables at the end of the sources page.
