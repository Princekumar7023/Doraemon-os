/** Today's figures against the targets, shared by the hub and the Calories and Nutrition screens. */
import { istClock } from '@/lib/dates';
import { macroTargets } from '@/lib/nutrition';
import { useClock, useToday } from '@/lib/useToday';

import { usePlan, useWeights, useWorkouts } from './body-queries';
import { DEFAULT_GOALS, sumToday } from './logic';
import { useGoals, useMealLogs, useWaterLogs } from './queries';
import { lastDays, minutesOn, nutrientTotals } from './stats';
import { suggestionLine } from './tips';

export function useTargets() {
  const goals = useGoals();
  const { profile, plan } = usePlan();
  // The stored goal is the target everywhere; the profile only computes what gets stored there.
  const kcal = goals.data?.calorie_goal ?? (goals.isError ? DEFAULT_GOALS.calorie_goal : undefined);
  const water = goals.data?.water_goal_ml ?? (goals.isError ? DEFAULT_GOALS.water_goal_ml : undefined);
  const macros =
    profile.data && plan && kcal !== undefined
      ? macroTargets(kcal, profile.data.weight_kg, profile.data.goal, plan.minor)
      : null;
  return { goals, profile, plan, kcal, water, macros };
}

const readHour = () => istClock(new Date().toISOString()).slice(0, 2);
const DAY_MS = 24 * 60 * 60 * 1000;

/** The one line of advice for now; null until there is something to judge by. */
export function useTip(): string | null {
  const today = useToday();
  const hour = Number(useClock(readHour));
  const { profile, kcal, water, macros } = useTargets();
  const meals = useMealLogs(today);
  const drinks = useWaterLogs(today);
  const workouts = useWorkouts(lastDays(today, 7)[0]);
  const weights = useWeights();

  if (!meals.data || !drinks.data || kcal === undefined || water === undefined) return null;
  const eaten = sumToday(meals.data, (row) => row.calories, today);
  const totals = nutrientTotals(meals.data);
  // A day with a meal that has no figure cannot be judged on that nutrient.
  const share = (key: 'protein_g' | 'fibre_g', target: number | undefined) =>
    target && meals.data.every((meal) => meal[key] != null) ? (totals[key] ?? 0) / target : null;
  const last = weights.data?.[0]?.logged_on;

  return suggestionLine({
    hour,
    meals: meals.data.length,
    protein: share('protein_g', macros?.protein),
    fibre: share('fibre_g', macros?.fibre),
    kcal: kcal > 0 ? eaten / kcal : null,
    water: water > 0 ? sumToday(drinks.data, (row) => row.ml, today) / water : null,
    workout: minutesOn(workouts.data ?? [], [today]),
    goal: profile.data?.goal ?? null,
    weighedDaysAgo: !weights.data
      ? 0
      : last
        ? Math.round((Date.parse(today) - Date.parse(last)) / DAY_MS)
        : null,
  });
}
