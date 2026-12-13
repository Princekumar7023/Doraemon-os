/** The briefing's sums: what the AI is told about the day, and the figures on the chips. */
import { sumToday, type Goals, type MealLog, type WaterLog } from '@/features/health/logic';
import { dailySpend, homeTasks, lastDays } from '@/features/home/logic';
import { totals, type Transaction } from '@/features/money/logic';
import { cut } from '@/features/notes/logic';
import type { Task } from '@/features/tasks/logic';
import type { DayPart } from '@/theme/dayPart';

/** How far back "a usual day" looks. */
const USUAL_DAYS = 30;
/** Spending this far either side of usual is still usual. */
const USUAL_BAND = 0.15;
const TITLES_MAX = 8;
const TITLE_CHARS = 80;

/** An average day's spending before today, from the first spending there is; null without any. */
export function usualDaily(rows: Transaction[], today: string): number | null {
  const days = lastDays(today, USUAL_DAYS + 1).slice(0, USUAL_DAYS);
  const spent = dailySpend(rows, days);
  const first = spent.findIndex((amount) => amount > 0);
  if (first === -1) return null;
  const since = spent.slice(first);
  return since.reduce((sum, amount) => sum + amount, 0) / since.length;
}

export type SpendWord = 'kuch nahi' | 'usual se kam' | 'usual jaisa' | 'usual se zyada';

/** Null when there is no usual day to compare with. */
export function spendWord(amount: number, usual: number | null): SpendWord | null {
  if (usual === null) return null;
  if (amount <= 0) return 'kuch nahi';
  if (amount < usual * (1 - USUAL_BAND)) return 'usual se kam';
  return amount > usual * (1 + USUAL_BAND) ? 'usual se zyada' : 'usual jaisa';
}

function topCategory(rows: Transaction[]): string | undefined {
  const spent = new Map<string, number>();
  for (const row of rows) {
    if (row.kind !== 'expense') continue;
    spent.set(row.category, (spent.get(row.category) ?? 0) + Number(row.amount));
  }
  return [...spent].sort((a, b) => b[1] - a[1])[0]?.[0];
}

type Facts = {
  tasks: Task[];
  transactions: Transaction[];
  water: WaterLog[];
  meals: MealLog[];
  goals: Goals;
  /** Percent of the month's whole budget used; null without one. */
  budgetUsed: number | null;
  today: string;
  part: DayPart;
};

export function briefingInput({ tasks, transactions, water, meals, goals, budgetUsed, today, part }: Facts) {
  const home = homeTasks(tasks, today);
  const titles = (late: boolean) =>
    home.open
      .filter((entry) => entry.overdue === late)
      .slice(0, TITLES_MAX)
      .map((entry) => cut(entry.task.title, TITLE_CHARS));
  const yesterday = lastDays(today, 2)[0];
  const before = transactions.filter((row) => row.occurred_on === yesterday);
  const month = transactions.filter((row) => row.occurred_on.startsWith(today.slice(0, 7)));
  const yesterdaySpent = totals(before).expense;

  return {
    today,
    partOfDay: part,
    tasks: { today: titles(false), overdue: titles(true), doneToday: home.done },
    money: {
      yesterdaySpent,
      yesterdayAgainstUsual: spendWord(yesterdaySpent, usualDaily(transactions, today)),
      yesterdayTopCategory: topCategory(before),
      monthSpent: totals(month).expense,
      monthTopCategory: topCategory(month),
      monthBudgetUsedPercent: budgetUsed,
    },
    water: { drunkMl: sumToday(water, (row) => row.ml, today), goalMl: goals.water_goal_ml },
    calories: { eaten: sumToday(meals, (row) => row.calories, today), goal: goals.calorie_goal },
  };
}

export type BriefingInput = ReturnType<typeof briefingInput>;

/** Nothing to say anything about: no AI call is spent on it. */
export function isQuiet({ tasks, money, water, calories }: BriefingInput): boolean {
  return (
    tasks.today.length + tasks.overdue.length + tasks.doneToday === 0 &&
    money.yesterdaySpent === 0 &&
    money.monthSpent === 0 &&
    water.drunkMl === 0 &&
    calories.eaten === 0
  );
}
