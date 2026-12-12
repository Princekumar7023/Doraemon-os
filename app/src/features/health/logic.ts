import { formatTime } from '@/features/tasks/logic';
import { istDayRange, todayIST } from '@/lib/dates';

import { MAX_MEAL_CALORIES } from './validators';

export type WaterLog = { id: string; ml: number; logged_at: string };
export type MealLog = {
  id: string;
  description: string;
  calories: number;
  estimated: boolean;
  logged_at: string;
};
export type Goals = { water_goal_ml: number; calorie_goal: number };

/** The same as the database's defaults (and spec section 5). */
export const DEFAULT_GOALS: Goals = { water_goal_ml: 3000, calorie_goal: 2000 };

export const WATER_SIZES = [250, 500] as const;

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

/** Calories typed by hand: a whole number the app can save, or null. */
export function parseCalories(text: string): number | null {
  const plain = text.replace(/[,\s]/g, '');
  if (!/^\d+$/.test(plain)) return null;
  const calories = Number(plain);
  return calories >= 1 && calories <= MAX_MEAL_CALORIES ? calories : null;
}

/** "5:05 PM", in India. */
export function istTime(instant: string): string {
  const day = todayIST(new Date(instant));
  const minutes = Math.floor((Date.parse(instant) - Date.parse(istDayRange(day).from)) / 60_000);
  return formatTime(`${Math.floor(minutes / 60)}:${minutes % 60}`);
}
