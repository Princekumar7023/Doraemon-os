import { formatTime } from '@/features/tasks/logic';
import { istClock, istDayRange } from '@/lib/dates';

import { MAX_MEAL_CALORIES } from './validators';

export type WaterLog = { id: string; ml: number; logged_at: string };
export type MealLog = {
  id: string;
  description: string;
  calories: number;
  estimated: boolean;
  logged_at: string;
  /** Grams; null or left out when not known. */
  protein_g?: number | null;
  carbs_g?: number | null;
  fat_g?: number | null;
  fibre_g?: number | null;
};
export type Goals = { water_goal_ml: number; calorie_goal: number };

/** The same as the database's defaults (and spec section 5). */
export const DEFAULT_GOALS: Goals = { water_goal_ml: 3000, calorie_goal: 2000 };

export const WATER_SIZES = [250, 500] as const;
/** The database's limits for one glass and for a goal. */
export const MAX_WATER_ML = 5000;
export const MAX_GOAL = 20_000;

/** A second tap on the same button within this long is the same tap. */
export const DOUBLE_TAP_MS = 600;

/** The sum over the rows logged on this IST day. */
export function sumToday<T extends { logged_at: string }>(
  rows: T[],
  pick: (row: T) => number,
  today: string,
): number {
  const { from, to } = istDayRange(today);
  const start = Date.parse(from);
  const end = Date.parse(to);
  return rows.reduce((sum, row) => {
    const at = Date.parse(row.logged_at);
    return at >= start && at < end ? sum + pick(row) : sum;
  }, 0);
}

export function newestFirst<T extends { logged_at: string }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => Date.parse(b.logged_at) - Date.parse(a.logged_at));
}

/** Share of the goal reached, as a whole percentage; it can be over 100. */
export function percent(total: number, goal: number): number {
  return goal > 0 ? Math.round((total / goal) * 100) : 0;
}

/** A typed whole number from 1 to `max`, such as "1,500"; null for anything else. */
function parseWhole(text: string, max: number): number | null {
  const plain = text.replace(/[,\s]/g, '');
  if (!/^\d+$/.test(plain)) return null;
  const value = Number(plain);
  return value >= 1 && value <= max ? value : null;
}

/** Calories typed by hand: a whole number the app can save, or null. */
export const parseCalories = (text: string) => parseWhole(text, MAX_MEAL_CALORIES);
export const parseWaterMl = (text: string) => parseWhole(text, MAX_WATER_ML);
export const parseGoal = (text: string) => parseWhole(text, MAX_GOAL);

/** "5:05 PM", in India. */
export function istTime(instant: string): string {
  return formatTime(istClock(instant));
}
