/** Home's sums and shapes, kept apart from the drawing so they can be tested on their own. */
import { totals, type Transaction } from '@/features/money/logic';
import { isDueToday, sortTasks, type Task } from '@/features/tasks/logic';
import { todayIST } from '@/lib/dates';
import type { DayPart } from '@/theme/dayPart';

const DAY_MS = 24 * 60 * 60 * 1000;

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

// A YYYY-MM-DD day is already India's; reading it at UTC midnight keeps the calendar parts as written.
const atNoZone = (day: string) => new Date(`${day}T00:00:00Z`);

const GREETINGS: Record<DayPart, string> = {
  subah: 'Good morning',
  dopahar: 'Good afternoon',
  shaam: 'Good evening',
  raat: 'Namaste',
};

export const greeting = (part: DayPart) => GREETINGS[part];

/** "Sunday, 13 December". */
export function longDate(day: string): string {
  const date = atNoZone(day);
  return `${WEEKDAYS[date.getUTCDay()]}, ${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`;
}

/** "Mon". */
export const weekday = (day: string) => WEEKDAYS[atNoZone(day).getUTCDay()].slice(0, 3);

/** "7 Dec". */
export function shortDay(day: string): string {
  const date = atNoZone(day);
  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()].slice(0, 3)}`;
}

/** The `count` India dates that end with `today`, oldest first. */
export function lastDays(today: string, count = 7): string[] {
  const end = atNoZone(today).getTime();
  return Array.from({ length: count }, (_, index) =>
    new Date(end - (count - 1 - index) * DAY_MS).toISOString().slice(0, 10),
  );
}

/** What was spent on each of these days; income is not spending. */
export function dailySpend(
  rows: Pick<Transaction, 'kind' | 'amount' | 'occurred_on'>[],
  days: string[],
): number[] {
  return days.map((day) => totals(rows.filter((row) => row.occurred_on === day)).expense);
}

/**
 * The height of each bar in a chart `height` tall: the biggest day fills it, a day with anything at
 * all shows at least `min`, and a day with nothing has no bar.
 */
export function barHeights(values: number[], height: number, min: number): number[] {
  const clean = values.map((value) => (Number.isFinite(value) && value > 0 ? value : 0));
  const max = Math.max(0, ...clean);
  return clean.map((value) => (value > 0 ? Math.max(min, Math.round((value / max) * height)) : 0));
}

/** How much of a ring is filled, 0 to 1. Unknown figures and a goal of nothing give an empty ring. */
export function ringShare(value: number | undefined, goal: number | undefined): number {
  if (value === undefined || goal === undefined || !(goal > 0) || !(value > 0)) return 0;
  return Math.min(1, value / goal);
}

export { ringArc } from '@/components/ui/ProgressRing';

export type HomeTask = { task: Task; overdue: boolean };
export type HomeTasks = {
  /** Open tasks that are overdue, then open tasks due today. */
  open: HomeTask[];
  overdue: number;
  /** Of the tasks due today. */
  done: number;
  total: number;
};

/** Overdue means open and due on an earlier India day; a time that has passed today is still today. */
export function homeTasks(tasks: Task[], today: string): HomeTasks {
  const dueToday = tasks.filter((task) => isDueToday(task, today));
  const late = tasks.filter(
    (task) => task.done_at === null && task.due_at !== null && todayIST(new Date(task.due_at)) < today,
  );
  const open = [
    ...sortTasks(late).map((task) => ({ task, overdue: true })),
    ...sortTasks(dueToday.filter((task) => task.done_at === null)).map((task) => ({
      task,
      overdue: false,
    })),
  ];
  return {
    open,
    overdue: late.length,
    done: dueToday.filter((task) => task.done_at !== null).length,
    total: dueToday.length,
  };
}

/** Monday to Sunday of the week `today` is in. */
export function weekDays(today: string): string[] {
  const at = atNoZone(today).getTime();
  const sinceMonday = (atNoZone(today).getUTCDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, index) =>
    new Date(at + (index - sinceMonday) * DAY_MS).toISOString().slice(0, 10),
  );
}

/** The head of the tasks card for the day picked in the week strip. */
export function tasksTitle(day: string, today: string): string {
  const apart = Math.round((atNoZone(day).getTime() - atNoZone(today).getTime()) / DAY_MS);
  if (apart === 0) return 'Aaj ke kaam';
  if (apart === 1) return 'Kal ke kaam';
  if (apart === -1) return 'Beete kal ke kaam';
  if (apart === 2) return 'Parso ke kaam';
  return `${WEEKDAYS[atNoZone(day).getUTCDay()]} ke kaam`;
}

/** What is due on a day that is not today: open ones first, then the done ones. */
export function tasksOn(tasks: Task[], day: string): Task[] {
  const due = sortTasks(tasks.filter((task) => isDueToday(task, day)));
  return [...due.filter((task) => task.done_at === null), ...due.filter((task) => task.done_at !== null)];
}
