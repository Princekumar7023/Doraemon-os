/** BMI, energy and macro targets, the week's sums and the tip rules. Expected figures worked by hand. */
import { itemMacros, mealMacros, parseMacro, parseMeal, renameItem, savedItems, setCalories, setGrams, toDraftItems } from '@/features/health/meal';
import type { MealLog } from '@/features/health/logic';
import { energySplit, nutrientTotals, weekDays, weeklyReport, weightTrend } from '@/features/health/stats';
import { STEADY_TIP, suggestionLine, TIPS, type TipFacts } from '@/features/health/tips';
import { checkProfile, parseMeasure, validateProfile, type ProfileDraft } from '@/features/health/validators';
import { bmi, bmiCategory, bmr, macroTargets, planFor, tdee, waterTargetMl, type Profile } from '@/lib/nutrition';

const TODAY = '2026-12-15';
/** 25 years old: BMR 700 + 1093.75 - 125 + 5 = 1673.75; BMI 70 / 3.0625 = 22.86. */
const MAN: Profile = {
  sex: 'male',
  birth_year: 2001,
  height_cm: 175,
  weight_kg: 70,
  activity: 'moderate',
  goal: 'maintain',
  kcal_override: null,
};
/** 30 years old: BMR 550 + 1000 - 150 - 161 = 1239. */
const WOMAN: Profile = {
  sex: 'female',
  birth_year: 1996,
  height_cm: 160,
  weight_kg: 55,
  activity: 'sedentary',
  goal: 'lose',
  kcal_override: null,
};

describe('BMI', () => {
  it('is weight over height squared, to one decimal', () => {
    expect(bmi(70, 175)).toBe(22.9);
    expect(bmi(55, 160)).toBe(21.5);
  });

  it.each([
    [18.4, 'Underweight'],
    [18.5, 'Normal'],
    [24.9, 'Normal'],
    [25, 'Overweight'],
    [29.9, 'Overweight'],
    [30, 'Obese'],
  ])('%s is %s', (value, category) => {
    expect(bmiCategory(value)).toBe(category);
  });
});

describe('energy', () => {
  it('follows Mifflin-St Jeor', () => {
    expect(bmr('male', 70, 175, 25)).toBe(1673.75);
    expect(bmr('female', 55, 160, 30)).toBe(1239);
  });

  it.each([
    ['sedentary', 2008.5],
    ['light', 2301.40625],
    ['moderate', 2594.3125],
    ['active', 2887.21875],
    ['very_active', 3180.125],
  ] as const)('multiplies for %s', (activity, expected) => {
    expect(tdee(1673.75, activity)).toBeCloseTo(expected, 5);
  });

  it('adjusts for the goal', () => {
    expect(planFor(MAN, TODAY).kcal).toBe(2594);
    expect(planFor({ ...MAN, goal: 'lose' }, TODAY).kcal).toBe(2194);
    expect(planFor({ ...MAN, goal: 'gain' }, TODAY).kcal).toBe(2894);
  });

  it('never goes under the floor', () => {
    // 1239 x 1.2 = 1486.8, less 400 = 1086.8.
    expect(planFor(WOMAN, TODAY).kcal).toBe(1200);
    // 70 years, 160 cm, 50 kg: BMR 1155, spent 1386, less 400 = 986.
    const old = { ...MAN, birth_year: 1956, height_cm: 160, weight_kg: 50, activity: 'sedentary', goal: 'lose' } as const;
    expect(planFor(old, TODAY).kcal).toBe(1500);
  });

  it('takes a typed target over the computed one', () => {
    const plan = planFor({ ...MAN, kcal_override: 1800 }, TODAY);
    expect([plan.computedKcal, plan.kcal]).toEqual([2594, 1800]);
  });
});

describe('macros and water', () => {
  it('splits a maintenance day', () => {
    // Protein 1.2 x 70 = 84; fat 648.5 / 9 = 72; carbs (2594 - 336 - 648) / 4 = 402.5; fibre 36.3.
    expect(planFor(MAN, TODAY).macros).toEqual({ protein: 84, fat: 72, carbs: 403, fibre: 36 });
  });

  it('gives more protein to lose or gain', () => {
    // 1.6 x 70 = 112; fat 548.5 / 9 = 61; carbs (2194 - 448 - 549) / 4 = 299.25; fibre 30.7.
    expect(planFor({ ...MAN, goal: 'lose' }, TODAY).macros).toEqual({ protein: 112, fat: 61, carbs: 299, fibre: 31 });
  });

  it('keeps fibre at 25 or more and carbs at zero or more', () => {
    // 1200: fat 33, carbs (1200 - 352 - 297) / 4 = 137.75, fibre 16.8 so 25.
    expect(planFor(WOMAN, TODAY).macros).toEqual({ protein: 88, fat: 33, carbs: 138, fibre: 25 });
    expect(macroTargets(500, 200, 'lose').carbs).toBe(0);
  });

  it('gives 35 ml a kilo, to the nearest 50', () => {
    expect(waterTargetMl(70)).toBe(2450);
    expect(waterTargetMl(55)).toBe(1950); // 1925
    expect(waterTargetMl(71)).toBe(2500); // 2485
  });
});

describe('under 18', () => {
  // 15 years: BMR 550 + 1031.25 - 75 + 5 = 1511.25; spent x 1.55 = 2342.4.
  const boy: Profile = { ...MAN, birth_year: 2011, height_cm: 165, weight_kg: 55, goal: 'lose' };

  it('gives no deficit, maintenance protein and no adult BMI band', () => {
    const plan = planFor(boy, TODAY);
    expect(plan).toMatchObject({ minor: true, category: null, bmi: 20.2, kcal: 2342 });
    expect(plan.macros.protein).toBe(66);
  });

  it('cannot be set below maintenance', () => {
    expect(planFor({ ...boy, kcal_override: 1500 }, TODAY).kcal).toBe(2342);
  });
});

describe('the profile form', () => {
  const draft: ProfileDraft = {
    sex: 'male',
    birthYear: '2001',
    height: '175',
    weight: '70.5',
    activity: 'light',
    goal: 'gain',
    kcal: '',
  };

  it('reads a filled form', () => {
    expect(checkProfile(draft, TODAY).profile).toEqual({
      sex: 'male',
      birth_year: 2001,
      height_cm: 175,
      weight_kg: 70.5,
      activity: 'light',
      goal: 'gain',
      kcal_override: null,
    });
  });

  it.each<[Partial<ProfileDraft>, RegExp]>([
    [{ sex: null }, /Male ya female/],
    [{ birthYear: '1900' }, /Janam/],
    [{ birthYear: '2025' }, /Janam/],
    [{ birthYear: 'abc' }, /Janam/],
    [{ height: '20' }, /Height/],
    [{ weight: '500' }, /Wazan/],
    [{ weight: '70.55' }, /Wazan/],
    [{ activity: null }, /Activity/],
    [{ goal: null }, /Goal/],
    [{ kcal: '900' }, /Calorie target/],
    [{ kcal: '9000' }, /Calorie target/],
  ])('refuses %j', (patch, problem) => {
    expect(checkProfile({ ...draft, ...patch }, TODAY)).toMatchObject({ profile: null, problem: expect.stringMatching(problem) });
  });

  it('ignores a typed target under 18', () => {
    expect(checkProfile({ ...draft, birthYear: '2012', kcal: '900' }, TODAY).profile?.kcal_override).toBeNull();
  });

  it('accepts a stored row and refuses a broken one', () => {
    expect(validateProfile({ ...MAN, height_cm: '175.0' })).toMatchObject({ height_cm: 175 });
    expect(validateProfile({ ...MAN, activity: 'lazy' })).toBeNull();
    expect(validateProfile(null)).toBeNull();
    expect(parseMeasure(' 62.5 ', { min: 20, max: 300 })).toBe(62.5);
  });
});

describe('macros of a meal', () => {
  const draftOf = (item: object) => toDraftItems(parseMeal({ items: [item] })!)[0];
  const unknownFood = { name: 'zunka special', qty: 1, unit: 'plate', grams: 200, calories: 300, protein_g: 10, carbs_g: 30, fat_g: 8, fibre_g: 4 };

  it('takes the AI’s figures for its own portion, and scales them with the weight', () => {
    const item = draftOf(unknownFood);
    expect(itemMacros(item)).toEqual({ protein_g: 10, carbs_g: 30, fat_g: 8, fibre_g: 4 });
    expect(itemMacros(setGrams(item, '100'))).toEqual({ protein_g: 5, carbs_g: 15, fat_g: 4, fibre_g: 2 });
    expect(savedItems([item])[0]).toMatchObject({ protein_g: 10 });
  });

  it('knows nothing once calories are typed by hand or the dish is another', () => {
    const item = draftOf(unknownFood);
    expect(itemMacros(setCalories(item, '500')).protein_g).toBeNull();
    expect(itemMacros(renameItem(item, 'kuch aur')).protein_g).toBeNull();
    expect(savedItems([setCalories(item, '500')])[0]).not.toHaveProperty('protein_g');
  });

  it('drops a figure that makes no sense, without losing the meal', () => {
    const item = draftOf({ ...unknownFood, protein_g: -1, fat_g: 'a lot', carbs_g: 9999 });
    expect(itemMacros(item)).toEqual({ protein_g: null, carbs_g: null, fat_g: null, fibre_g: 4 });
  });

  it('gives a meal no total for a figure any item lacks', () => {
    const items = [draftOf(unknownFood), draftOf({ ...unknownFood, name: 'other thing', protein_g: undefined })];
    expect(mealMacros(items)).toEqual({ protein_g: null, carbs_g: 60, fat_g: 16, fibre_g: 8 });
  });

  it('reads typed grams', () => {
    expect([parseMacro(''), parseMacro('12.5'), parseMacro('-1'), parseMacro('501')]).toEqual([null, 12.5, undefined, undefined]);
  });
});

const meal = (day: string, calories: number, macros: Partial<MealLog> = {}): MealLog => ({
  id: `${day}-${calories}`,
  description: 'x',
  calories,
  estimated: true,
  logged_at: `${day}T06:00:00.000Z`,
  ...macros,
});

describe('sums', () => {
  it('runs a week from Monday to Sunday', () => {
    const week = weekDays(TODAY);
    expect([week[0], week[1], week[6]]).toEqual(['2026-12-14', TODAY, '2026-12-20']);
    expect(weekDays('2026-12-20')).toEqual(week);
  });

  it('leaves meals without figures out, and counts them', () => {
    const meals = [meal(TODAY, 300, { protein_g: 10, carbs_g: 10, fat_g: 10 }), meal(TODAY, 200)];
    expect(nutrientTotals(meals)).toEqual({ protein_g: 10, carbs_g: 10, fat_g: 10, fibre_g: null, missing: 1 });
    // 40, 40 and 90 kcal of 170.
    expect(energySplit(meals)).toEqual({ protein: 24, carbs: 24, fat: 53 });
    expect(energySplit([meal(TODAY, 200)])).toBeNull();
  });

  const weigh = (logged_on: string, kg: number) => ({ id: logged_on, kg, logged_on, created_at: `${logged_on}T00:00:00Z` });

  it('compares the latest weight with the first ever', () => {
    const trend = weightTrend([weigh('2026-12-14', 68.5), weigh('2026-10-01', 70)], TODAY);
    expect(trend.change).toBe(-1.5);
    expect(trend.points).toEqual([{ day: '2026-12-14', kg: 68.5 }]);
    expect(weightTrend([weigh('2026-12-14', 68)], TODAY).change).toBeNull();
  });

  it('reports the last seven days', () => {
    const days = ['2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', TODAY];
    const report = weeklyReport({
      days,
      meals: [
        meal('2026-12-14', 2000, { protein_g: 90 }),
        meal(TODAY, 1000, { protein_g: 90 }),
        meal(TODAY, 500),
        meal('2026-12-01', 9000),
      ],
      water: [{ id: 'w', ml: 3000, logged_at: `${TODAY}T06:00:00.000Z` }],
      weights: [weigh('2026-12-01', 70), weigh('2026-12-12', 69.2)],
      workouts: [{ id: 'a', kind: 'walk', minutes: 30, kcal_burned: null, logged_on: TODAY, created_at: '' }],
      kcalTarget: 2000,
      proteinTarget: 80,
      waterGoal: 2450,
    });
    expect(report).toMatchObject({
      foodDays: 2,
      averageKcal: 1750,
      // Today has a meal without protein, so only the 14th counts.
      proteinDays: 1,
      waterDays: 1,
      weightChange: -0.8,
      workoutMinutes: 30,
      empty: false,
    });
  });
});

describe('the tip line', () => {
  const fine: TipFacts = {
    hour: 13,
    meals: 2,
    protein: 0.7,
    fibre: 0.7,
    kcal: 0.6,
    water: 0.8,
    workout: 0,
    goal: 'maintain',
    weighedDaysAgo: 1,
  };

  it('suggests protein foods after 5 PM when under 60% of the target', () => {
    const line = suggestionLine({ ...fine, hour: 17, protein: 0.5 });
    for (const food of ['ande', 'paneer', 'chana', 'dal', 'chicken']) expect(line).toContain(food);
    expect(suggestionLine({ ...fine, hour: 16, protein: 0.5 })).not.toBe(line);
  });

  it('says nothing is wrong when nothing is', () => {
    expect(suggestionLine(fine)).toBe(STEADY_TIP);
  });

  it('does not judge a figure it does not have', () => {
    expect(suggestionLine({ ...fine, hour: 17, protein: null, fibre: null, workout: 10 })).toBe(STEADY_TIP);
  });

  it('has about fifteen lines, all different', () => {
    expect(TIPS.length).toBeGreaterThanOrEqual(15);
    expect(new Set(TIPS.map(([, line]) => line)).size).toBe(TIPS.length);
  });
});
