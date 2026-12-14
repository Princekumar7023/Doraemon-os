import { z } from 'zod';

import { ADULT_AGE, ageOn, KCAL_FLOOR, KCAL_MAX, type Activity, type Goal, type Profile, type Sex } from '@/lib/nutrition';

export type MealItem = { name: string; calories: number };
export type MealEstimate = { items: MealItem[]; total: number };

export const MAX_ITEM_CALORIES = 3000;
export const MAX_MEAL_CALORIES = 5000;
export const DESCRIPTION_MAX = 1000;
export const MAX_ITEMS = 30;
export const NAME_MAX = 80;

// Cut by characters, not UTF-16 units: half an emoji (or a NUL) is refused by the database.
const clean = (text: string, max: number) =>
  Array.from(text.replaceAll('\u0000', '').trim()).slice(0, max).join('').trim();

/** A meal as typed, ready to save; '' if there is nothing in it. */
export const cleanDescription = (text: string) => clean(text, DESCRIPTION_MAX);
export const cleanName = (name: string) => clean(name, NAME_MAX);

const Item = z.object({
  name: z.string().transform(cleanName).pipe(z.string().min(1)),
  calories: z.number().int().min(0).max(MAX_ITEM_CALORIES),
});

const Estimate = z.object({ items: z.array(Item).min(1).max(MAX_ITEMS) });

/**
 * Turns the AI's untrusted estimate into one that is safe to save, or null. One bad item rejects
 * the whole answer, since leaving it out would undercount. The total is added up here; the
 * model's own total is ignored.
 */
export function validateMealEstimate(raw: unknown): MealEstimate | null {
  const parsed = Estimate.safeParse(raw);
  if (!parsed.success) return null;
  const { items } = parsed.data;
  const total = items.reduce((sum, item) => sum + item.calories, 0);
  return total >= 1 && total <= MAX_MEAL_CALORIES ? { items, total } : null;
}

export const SEXES = ['male', 'female'] as const satisfies readonly Sex[];
export const ACTIVITIES = ['sedentary', 'light', 'moderate', 'active', 'very_active'] as const satisfies readonly Activity[];
export const GOALS = ['lose', 'maintain', 'gain'] as const satisfies readonly Goal[];
export const AGE_LIMITS = { min: 5, max: 110 };
export const HEIGHT_CM = { min: 100, max: 250 };
export const WEIGHT_KG = { min: 20, max: 300 };

/** A stored profile, checked before anything is computed from it; null if it is not usable. */
const StoredProfile = z.object({
  sex: z.enum(SEXES),
  birth_year: z.number().int().min(1900).max(2100),
  height_cm: z.coerce.number().min(50).max(272),
  weight_kg: z.coerce.number().min(2).max(500),
  activity: z.enum(ACTIVITIES),
  goal: z.enum(GOALS),
  kcal_override: z.number().int().min(1).max(20000).nullable().catch(null),
});

export function validateProfile(raw: unknown): Profile | null {
  const parsed = StoredProfile.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

/** A figure with at most one decimal inside the limits, or null. */
export function parseMeasure(text: string, limits: { min: number; max: number }): number | null {
  const plain = text.trim();
  if (!/^\d+(\.\d)?$/.test(plain)) return null;
  const value = Number(plain);
  return value >= limits.min && value <= limits.max ? value : null;
}

/** The profile form as typed. */
export type ProfileDraft = {
  sex: Sex | null;
  birthYear: string;
  height: string;
  weight: string;
  activity: Activity | null;
  goal: Goal | null;
  /** '' is "work it out". */
  kcal: string;
};

export type ProfileCheck = { profile: Profile; problem: null } | { profile: null; problem: string };

/** The form's answers as a profile, or the first thing wrong with them, in words. */
export function checkProfile(draft: ProfileDraft, today: string): ProfileCheck {
  const no = (problem: string): ProfileCheck => ({ profile: null, problem });
  const year = Number(today.slice(0, 4));
  const { sex, activity, goal } = draft;
  if (!sex) return no('Male ya female chuno.');
  const birth = /^\d{4}$/.test(draft.birthYear.trim()) ? Number(draft.birthYear.trim()) : null;
  if (birth === null || birth < year - AGE_LIMITS.max || birth > year - AGE_LIMITS.min) {
    return no(`Janam ka saal ${year - AGE_LIMITS.max} se ${year - AGE_LIMITS.min} ke beech likho.`);
  }
  const height = parseMeasure(draft.height, HEIGHT_CM);
  if (height === null) return no(`Height ${HEIGHT_CM.min} se ${HEIGHT_CM.max} cm likho.`);
  const weight = parseMeasure(draft.weight, WEIGHT_KG);
  if (weight === null) return no(`Wazan ${WEIGHT_KG.min} se ${WEIGHT_KG.max} kg likho.`);
  if (!activity) return no('Activity chuno.');
  if (!goal) return no('Goal chuno.');
  let override: number | null = null;
  // Under 18 there is no target to type: it is the maintenance figure.
  if (draft.kcal.trim() !== '' && ageOn(birth, today) >= ADULT_AGE) {
    override = /^\d+$/.test(draft.kcal.trim()) ? Number(draft.kcal.trim()) : NaN;
    const floor = KCAL_FLOOR[sex];
    if (!(override >= floor && override <= KCAL_MAX)) {
      return no(`Calorie target ${floor} se ${KCAL_MAX} ke beech likho, ya khali chhodo.`);
    }
  }
  return {
    problem: null,
    profile: { sex, birth_year: birth, height_cm: height, weight_kg: weight, activity, goal, kcal_override: override },
  };
}
