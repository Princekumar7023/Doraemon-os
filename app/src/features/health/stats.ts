/** Sums over days for the Health screens. Pure; every day is an India date. */
import { lastDays } from '@/features/home/logic';
import { istDayRange, todayIST } from '@/lib/dates';

import type { MealLog, WaterLog } from './logic';

const DAY_MS = 24 * 60 * 60 * 1000;
const tenth = (value: number) => Math.round(value * 10) / 10;

/** Monday to Sunday of the week `today` is in. */
export function weekDays(today: string): string[] {
  const at = Date.parse(`${today}T00:00:00Z`);
  const sinceMonday = (new Date(at).getUTCDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, index) =>
    new Date(at + (index - sinceMonday) * DAY_MS).toISOString().slice(0, 10),
  );
}

export const dayOf = (instant: string) => todayIST(new Date(instant));

/** The instants that bound a run of days, for a query. */
export const rangeOf = (days: string[]) => ({
  from: istDayRange(days[0]).from,
  to: istDayRange(days[days.length - 1]).to,
});

export { lastDays };

export function perDay<T extends { logged_at: string }>(
  rows: T[],
  days: string[],
  pick: (row: T) => number,
): number[] {
  const sums = new Map<string, number>();
  for (const row of rows) {
    const day = dayOf(row.logged_at);
    sums.set(day, (sums.get(day) ?? 0) + pick(row));
  }
  return days.map((day) => sums.get(day) ?? 0);
}

export const NUTRIENTS = ['protein_g', 'carbs_g', 'fat_g', 'fibre_g'] as const;
type Nutrient = (typeof NUTRIENTS)[number];

export type NutrientTotals = Record<Nutrient, number | null> & {
  /** Meals without protein, carbs or fat: left out of the sums, and said so on screen. */
  missing: number;
};

/** What the meals that have figures add up to; null where none has. */
export function nutrientTotals(meals: MealLog[]): NutrientTotals {
  const sum = (key: Nutrient) => {
    const known = meals.flatMap((meal) => {
      const value = meal[key];
      return typeof value === 'number' ? [value] : [];
    });
    return known.length ? tenth(known.reduce((total, value) => total + value, 0)) : null;
  };
  return {
    protein_g: sum('protein_g'),
    carbs_g: sum('carbs_g'),
    fat_g: sum('fat_g'),
    fibre_g: sum('fibre_g'),
    missing: meals.filter((meal) => meal.protein_g == null || meal.carbs_g == null || meal.fat_g == null).length,
  };
}

/**
 * The share of the energy that came from protein, carbs and fat (4, 4 and 9 kcal a gram), in whole
 * percent, over the meals that have all three. Null without any.
 */
export function energySplit(meals: MealLog[]): { protein: number; carbs: number; fat: number } | null {
  let protein = 0;
  let carbs = 0;
  let fat = 0;
  for (const meal of meals) {
    if (meal.protein_g == null || meal.carbs_g == null || meal.fat_g == null) continue;
    protein += meal.protein_g * 4;
    carbs += meal.carbs_g * 4;
    fat += meal.fat_g * 9;
  }
  const all = protein + carbs + fat;
  if (all <= 0) return null;
  const share = (part: number) => Math.round((part / all) * 100);
  return { protein: share(protein), carbs: share(carbs), fat: share(fat) };
}

export type Weigh = { id: string; kg: number; logged_on: string; created_at: string };

/** Oldest first; the last entry of a day stands for it. */
export function weightByDay(logs: Weigh[]): { day: string; kg: number }[] {
  const byDay = new Map<string, number>();
  for (const log of [...logs].sort(
    (a, b) => a.logged_on.localeCompare(b.logged_on) || a.created_at.localeCompare(b.created_at),
  )) {
    byDay.set(log.logged_on, log.kg);
  }
  return [...byDay].map(([day, kg]) => ({ day, kg }));
}

/** The last 30 days' line, and the change from the very first weight to the latest. */
export function weightTrend(logs: Weigh[], today: string) {
  const all = weightByDay(logs);
  const from = lastDays(today, 30)[0];
  return {
    points: all.filter((point) => point.day >= from),
    latest: all.at(-1) ?? null,
    change: all.length > 1 ? tenth(all[all.length - 1].kg - all[0].kg) : null,
  };
}

export type Workout = { id: string; kind: string; minutes: number; kcal_burned: number | null; logged_on: string; created_at: string };

export const minutesOn = (workouts: Workout[], days: string[]) =>
  workouts.filter((one) => days.includes(one.logged_on)).reduce((sum, one) => sum + one.minutes, 0);

type ReportInput = {
  days: string[];
  meals: MealLog[];
  water: WaterLog[];
  weights: Weigh[];
  workouts: Workout[];
  kcalTarget: number;
  /** Null without a profile. */
  proteinTarget: number | null;
  waterGoal: number;
};

export function weeklyReport({ days, meals, water, weights, workouts, kcalTarget, proteinTarget, waterGoal }: ReportInput) {
  const inDays = meals.filter((meal) => days.includes(dayOf(meal.logged_at)));
  const eaten = perDay(inDays, days, (meal) => meal.calories).filter((kcal) => kcal > 0);
  const drunk = perDay(water, days, (row) => row.ml);
  // A day counts only when every meal of it has protein: a part sum could not show a miss.
  const proteinDays =
    proteinTarget === null
      ? null
      : days.filter((day) => {
          const own = inDays.filter((meal) => dayOf(meal.logged_at) === day);
          return own.length > 0 && own.every((meal) => meal.protein_g != null) &&
            own.reduce((sum, meal) => sum + (meal.protein_g ?? 0), 0) >= proteinTarget;
        }).length;
  const points = weightByDay(weights).filter((point) => point.day <= days[days.length - 1]);
  const before = points.filter((point) => point.day < days[0]).at(-1);
  const during = points.filter((point) => point.day >= days[0]);
  const start = before ?? during[0];
  const end = during.at(-1);
  return {
    foodDays: eaten.length,
    averageKcal: eaten.length ? Math.round(eaten.reduce((sum, kcal) => sum + kcal, 0) / eaten.length) : null,
    kcalTarget,
    proteinDays,
    waterDays: drunk.filter((ml) => ml >= waterGoal).length,
    weightChange: start && end && start !== end ? tenth(end.kg - start.kg) : null,
    workoutMinutes: minutesOn(workouts, days),
    empty: eaten.length === 0 && drunk.every((ml) => ml === 0) && during.length === 0 && minutesOn(workouts, days) === 0,
  };
}
