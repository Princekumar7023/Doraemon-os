/** Streaks and figures from the ticked days. A day is an India date, YYYY-MM-DD. */
import { lastDays } from '@/features/home/logic';

export type Habit = {
  id: string;
  name: string;
  icon: string;
  /** HH:mm in India; null without a reminder. */
  remind_time: string | null;
  archived_at: string | null;
  created_at: string;
};

export type HabitLog = { habit_id: string; day: string };

export const MILESTONES = [7, 21, 30, 100] as const;
/** The streak lengths that get their own line of praise. */
export const CHEERED = [3, 7, 21, 30, 100] as const;
export const NAME_MAX = 200;

const DAY_MS = 24 * 60 * 60 * 1000;
const at = (day: string) => Date.parse(`${day}T00:00:00Z`);
export const addDays = (day: string, count: number) =>
  new Date(at(day) + count * DAY_MS).toISOString().slice(0, 10);

/**
 * Consecutive days back from `today`; if today is not ticked the count starts from yesterday, since
 * the day is not over. Duplicates are ignored; any gap ends it.
 */
export function computeStreak(days: readonly string[], today: string): number {
  const ticked = new Set(days);
  let day = ticked.has(today) ? today : addDays(today, -1);
  let count = 0;
  while (ticked.has(day)) {
    count += 1;
    day = addDays(day, -1);
  }
  return count;
}

export function bestStreak(days: readonly string[]): number {
  const sorted = [...new Set(days)].sort();
  let best = 0;
  let run = 0;
  sorted.forEach((day, index) => {
    run = index > 0 && addDays(sorted[index - 1], 1) === day ? run + 1 : 1;
    best = Math.max(best, run);
  });
  return best;
}

export type HabitStats = {
  habit: Habit;
  days: string[];
  doneToday: boolean;
  streak: number;
  best: number;
  /** The last seven days, oldest first, ending with today. */
  week: boolean[];
  total: number;
};

export function statsOf(habit: Habit, logs: readonly HabitLog[], today: string): HabitStats {
  const days = [...new Set(logs.filter((log) => log.habit_id === habit.id).map((log) => log.day))];
  const ticked = new Set(days);
  return {
    habit,
    days,
    doneToday: ticked.has(today),
    streak: computeStreak(days, today),
    best: bestStreak(days),
    week: lastDays(today).map((day) => ticked.has(day)),
    total: days.length,
  };
}

/** The habits in use, in the order they were made. */
export function activeStats(habits: readonly Habit[], logs: readonly HabitLog[], today: string): HabitStats[] {
  return habits
    .filter((habit) => !habit.archived_at)
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map((habit) => statsOf(habit, logs, today));
}

export function daySummary(stats: readonly HabitStats[]) {
  const done = stats.filter((one) => one.doneToday).length;
  return {
    total: stats.length,
    done,
    left: stats.length - done,
    bestCurrent: Math.max(0, ...stats.map((one) => one.streak)),
  };
}

export type Situation =
  | { kind: 'milestone'; reached: (typeof CHEERED)[number] }
  | { kind: 'allDone' | 'broken' | 'nudge' | 'ordinary' };

/** What the motivation line should be about. */
export function situationOf(stats: readonly HabitStats[], today: string): Situation {
  const reached = [...CHEERED]
    .reverse()
    .find((length) => stats.some((one) => one.doneToday && one.streak === length));
  if (reached) return { kind: 'milestone', reached };
  const { total, done } = daySummary(stats);
  if (total > 0 && done === total) return { kind: 'allDone' };
  if (done > 0) return { kind: 'ordinary' };
  // A streak that stopped in the last week, with nothing ticked today yet: a gentle comeback.
  const lapsed = stats.some(
    (one) => one.streak === 0 && one.days.some((day) => day >= addDays(today, -7)),
  );
  return { kind: lapsed ? 'broken' : 'nudge' };
}

/** A month (YYYY-MM) as weeks from Monday; null cells are outside it. */
export function monthWeeks(month: string): (string | null)[][] {
  const [year, number] = month.split('-').map(Number);
  const length = new Date(Date.UTC(year, number, 0)).getUTCDate();
  const lead = (new Date(Date.UTC(year, number - 1, 1)).getUTCDay() + 6) % 7;
  const cells: (string | null)[] = [
    ...Array<null>(lead).fill(null),
    ...Array.from({ length }, (_, index) => `${month}-${String(index + 1).padStart(2, '0')}`),
  ];
  while (cells.length % 7 !== 0) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, week) => cells.slice(week * 7, week * 7 + 7));
}

export function shiftMonth(month: string, by: number): string {
  const [year, number] = month.split('-').map(Number);
  return new Date(Date.UTC(year, number - 1 + by, 1)).toISOString().slice(0, 7);
}

/** True when the ticked day is part of a run of three or more: drawn stronger. */
export function inLongRun(ticked: ReadonlySet<string>, day: string): boolean {
  let length = 1;
  for (let back = addDays(day, -1); ticked.has(back); back = addDays(back, -1)) length += 1;
  for (let next = addDays(day, 1); ticked.has(next); next = addDays(next, 1)) length += 1;
  return length >= 3;
}

/**
 * Of the days that could have been ticked this month (from the habit's start, up to today), how
 * many were.
 */
export function monthProgress(days: readonly string[], month: string, today: string, start: string) {
  const first = [start, ...days].sort()[0];
  const weeks = monthWeeks(month).flat();
  const possible = weeks.filter((day) => day !== null && day >= first && day <= today).length;
  const done = new Set(days.filter((day) => day.startsWith(month) && day <= today)).size;
  return { done, possible };
}
