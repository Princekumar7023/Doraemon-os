/** The briefing's sums: what the AI is told about the day, and the figures on the chips. */
import { billsDueSoon, type Bill } from '@/features/bills/logic';
import type { CalendarBriefing } from '@/features/google/calendar';
import { sumToday, type Goals, type MealLog, type WaterLog } from '@/features/health/logic';
import { dailySpend, homeTasks, lastDays } from '@/features/home/logic';
import { totals, type Transaction } from '@/features/money/logic';
import { partsOf } from '@/features/money/split';
import { cut } from '@/features/notes/logic';
import type { Task } from '@/features/tasks/logic';
import type { DayPart } from '@/theme/dayPart';

/** How far back "a usual day" looks. */
const USUAL_DAYS = 30;
/** Spending this far either side of usual is still usual. */
const USUAL_BAND = 0.15;
const TITLES_MAX = 8;
const TITLE_CHARS = 80;
const BILL_NAMES_MAX = 5;
const BILL_NAME_CHARS = 40;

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
    for (const part of partsOf(row)) spent.set(part.category, (spent.get(part.category) ?? 0) + part.amount);
  }
  return [...spent].sort((a, b) => b[1] - a[1])[0]?.[0];
}

const PROPER = new Set(
  ('India Indian Hindi English Android Google Delhi Mumbai Bharat Rupee Rupees January February March April May June ' +
    'July August September October November December Monday Tuesday Wednesday Thursday Friday Saturday Sunday').split(' '),
);
// Words that a Title Case title may leave small.
const MINOR = new Set('a an the of in on to for and or vs ka ki ke ko se aur hai par mein'.split(' '));
const PLAIN_CAPITAL = /^[A-Z][a-z'’-]*$/;
const bare = (word: string) => word.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9'’]+$/g, '');

/**
 * A Title Case heading in sentence case; anything else as it came. Acronyms (UPI), mixed words
 * (iPhone), common proper names and the first word of a sentence keep their capitals.
 */
export function sentenceCase(title: string): string {
  const words = title.split(' ');
  const rest = words
    .slice(1)
    .map(bare)
    .filter((word) => /^[A-Za-z]/.test(word) && !MINOR.has(word.toLowerCase()));
  if (rest.length === 0 || !rest.every((word) => /^[A-Z]/.test(word))) return title;
  return words
    .map((word, index) => {
      const plain = bare(word);
      const starts = index === 0 || /[.:?!–—]$/.test(words[index - 1]);
      return starts || !PLAIN_CAPITAL.test(plain) || PROPER.has(plain) ? word : word.toLowerCase();
    })
    .join(' ');
}

const KEYBOARD_MASH = /asdf|sdfg|dfgh|fghj|ghjk|hjkl|qwer|wert|zxcv|xcvb/i;
const TEST_WORDS = /^(?:test(?:ing)?|abc+|xyz|demo|sample|temp|untitled|hello|hi)[\s\d.!?-]*$/i;

/** A title that looks like a try-out or random typing: not worth talking about. */
export function looksJunk(title: string): boolean {
  const letters = title.replace(/[^A-Za-z\u0900-\u097F]/g, '');
  return (
    letters.length < 3 ||
    /(.)\1{3,}/i.test(title) ||
    /^(.)\1+$/i.test(letters) ||
    TEST_WORDS.test(title.trim()) ||
    KEYBOARD_MASH.test(letters)
  );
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
  /** Counts only: a habit's name is never sent. Null when unknown. */
  habits?: { total: number; leftToday: number; bestStreak: number } | null;
  /** Unpaid bills; null when unknown. Only counts and names are sent, never amounts. */
  bills?: Bill[] | null;
  /** Today's and tomorrow's events: counts and titles only. Null when not connected or off. */
  calendar?: CalendarBriefing | null;
};

export function briefingInput({ tasks, transactions, water, meals, goals, budgetUsed, today, part, habits, bills, calendar }: Facts) {
  const home = homeTasks(tasks, today);
  const named = home.open.filter((entry) => !looksJunk(entry.task.title));
  const unnamed = home.open.length - named.length;
  const titles = (late: boolean) =>
    named
      .filter((entry) => entry.overdue === late)
      .slice(0, TITLES_MAX)
      .map((entry) => cut(entry.task.title, TITLE_CHARS));
  const yesterday = lastDays(today, 2)[0];
  const before = transactions.filter((row) => row.occurred_on === yesterday);
  const month = transactions.filter((row) => row.occurred_on.startsWith(today.slice(0, 7)));
  const yesterdaySpent = totals(before).expense;
  const due = bills ? billsDueSoon(bills, today) : null;

  return {
    today,
    partOfDay: part,
    tasks: {
      today: titles(false),
      overdue: titles(true),
      doneToday: home.done,
      // Open tasks whose titles are not worth sending.
      ...(unnamed > 0 && { unnamed }),
    },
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
    ...(habits && habits.total > 0 && { habits }),
    ...(due &&
      due.dueIn3Days + due.overdue > 0 && {
        bills: { ...due, names: due.names.slice(0, BILL_NAMES_MAX).map((name) => cut(name, BILL_NAME_CHARS)) },
      }),
    ...(calendar && calendar.today.count + calendar.tomorrow.count > 0 && { calendar }),
  };
}

export type BriefingInput = ReturnType<typeof briefingInput>;

/** Nothing to say anything about: no AI call is spent on it. */
export function isQuiet({ tasks, money, water, calories, habits, bills, calendar }: BriefingInput): boolean {
  return (
    !habits &&
    !bills &&
    !calendar &&
    tasks.today.length + tasks.overdue.length + tasks.doneToday + (tasks.unnamed ?? 0) === 0 &&
    money.yesterdaySpent === 0 &&
    money.monthSpent === 0 &&
    water.drunkMl === 0 &&
    calories.eaten === 0
  );
}
