/**
 * BMI, energy and macro targets. Pure arithmetic, no I/O, so every number on the Health screens can
 * be checked by hand. These are estimates, not medical advice: the screens say so.
 */

export type Sex = 'male' | 'female';
export type Activity = 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active';
export type Goal = 'lose' | 'maintain' | 'gain';

export type Profile = {
  sex: Sex;
  birth_year: number;
  height_cm: number;
  weight_kg: number;
  activity: Activity;
  goal: Goal;
  /** A calorie target typed over the computed one. */
  kcal_override: number | null;
};

export const DISCLAIMER = 'Ye andaaza hai, doctor ya dietitian ki salah nahi.';
export const INDIAN_BMI_NOTE = 'Indians ke liye 23+ bhi overweight maana jaata hai (Asia-Pacific).';
export const MINOR_NOTE = '18 se kam umar mein koi deficit nahi. Doctor se poochho.';

export const ADULT_AGE = 18;
export const ACTIVITY_FACTORS: Record<Activity, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};
export const GOAL_ADJUST: Record<Goal, number> = { lose: -400, maintain: 0, gain: 300 };
export const KCAL_FLOOR: Record<Sex, number> = { male: 1500, female: 1200 };
/** The highest target the app accepts typed by hand. */
export const KCAL_MAX = 6000;

const PROTEIN_PER_KG: Record<Goal, number> = { lose: 1.6, gain: 1.6, maintain: 1.2 };
const FAT_SHARE = 0.25;
const FIBRE_PER_1000 = 14;
const FIBRE_MIN = 25;
const WATER_PER_KG = 35;
const WATER_STEP = 50;

const oneDecimal = (value: number) => Math.round(value * 10) / 10;

export function bmi(weightKg: number, heightCm: number): number {
  const metres = heightCm / 100;
  return oneDecimal(weightKg / (metres * metres));
}

export type BmiCategory = 'Underweight' | 'Normal' | 'Overweight' | 'Obese';

/** The WHO bands, on the BMI as shown (one decimal). Meant for adults only. */
export function bmiCategory(value: number): BmiCategory {
  if (value < 18.5) return 'Underweight';
  if (value < 25) return 'Normal';
  return value < 30 ? 'Overweight' : 'Obese';
}

/** Age in whole years, from the birth year alone, on an India date (YYYY-MM-DD). */
export const ageOn = (birthYear: number, today: string) => Number(today.slice(0, 4)) - birthYear;

/** Mifflin-St Jeor. */
export function bmr(sex: Sex, weightKg: number, heightCm: number, age: number): number {
  return 10 * weightKg + 6.25 * heightCm - 5 * age + (sex === 'male' ? 5 : -161);
}

export const tdee = (rest: number, activity: Activity) => rest * ACTIVITY_FACTORS[activity];

export const waterTargetMl = (weightKg: number) =>
  Math.round((WATER_PER_KG * weightKg) / WATER_STEP) * WATER_STEP;

export type Macros = { protein: number; carbs: number; fat: number; fibre: number };

/** Grams to aim at for a day of `kcal`. Under 18 the protein is the maintenance figure. */
export function macroTargets(kcal: number, weightKg: number, goal: Goal, minor = false): Macros {
  const protein = Math.round(PROTEIN_PER_KG[minor ? 'maintain' : goal] * weightKg);
  const fat = Math.round((kcal * FAT_SHARE) / 9);
  return {
    protein,
    fat,
    carbs: Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4)),
    fibre: Math.max(FIBRE_MIN, Math.round((FIBRE_PER_1000 * kcal) / 1000)),
  };
}

export type Plan = {
  age: number;
  /** Under 18: BMI only, maintenance targets, no deficit. */
  minor: boolean;
  bmi: number;
  /** Null under 18: the adult bands do not apply. */
  category: BmiCategory | null;
  bmr: number;
  tdee: number;
  /** What the formulas give, before any typed target. */
  computedKcal: number;
  /** The day's target: the typed one if there is one. */
  kcal: number;
  macros: Macros;
  waterMl: number;
};

export function planFor(profile: Profile, today: string): Plan {
  const { sex, birth_year, height_cm, weight_kg, activity, goal, kcal_override } = profile;
  const age = ageOn(birth_year, today);
  const minor = age < ADULT_AGE;
  const rest = bmr(sex, weight_kg, height_cm, age);
  const spent = tdee(rest, activity);
  const computedKcal = minor
    ? Math.round(spent)
    : Math.max(KCAL_FLOOR[sex], Math.round(spent + GOAL_ADJUST[goal]));
  // A typed target never makes a deficit for someone under 18.
  const kcal = kcal_override === null ? computedKcal : minor ? Math.max(computedKcal, kcal_override) : kcal_override;
  const value = bmi(weight_kg, height_cm);
  return {
    age,
    minor,
    bmi: value,
    category: minor ? null : bmiCategory(value),
    bmr: Math.round(rest),
    tdee: Math.round(spent),
    computedKcal,
    kcal,
    macros: macroTargets(kcal, weight_kg, goal, minor),
    waterMl: waterTargetMl(weight_kg),
  };
}
