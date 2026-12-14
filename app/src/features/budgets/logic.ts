/**
 * The sums behind budgets, the Money screen's charts, the savings goal and the budget alerts.
 * Money is added in paise. A month is `YYYY-MM`, and every date it is compared with is already
 * India's (`occurred_on`, `useToday()`), so no time zone is involved here.
 */
import { totals, type Transaction } from '@/features/money/logic';
import { partsOf } from '@/features/money/split';
import { CATEGORIES } from '@/lib/categories';

/** The budget for the whole month, stored beside the category budgets. */
export const OVERALL = 'Overall';
export const BUDGET_CATEGORIES: readonly string[] = [OVERALL, ...CATEGORIES.expense];
export const TREND_MONTHS = 6;

export type Budget = { category: string; monthly_limit: number };
type Spend = Pick<Transaction, 'kind' | 'amount' | 'category' | 'occurred_on' | 'splits'>;

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const paise = (rupees: number) => Math.round(rupees * 100);
const inMonth = (month: string) => (row: { occurred_on: string }) => row.occurred_on.startsWith(`${month}-`);

export const monthOf = (day: string) => day.slice(0, 7);

/** Months since year zero, so that months can be added and subtracted. */
const ordinal = (month: string) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1;

export function shiftMonth(month: string, by: number): string {
  const n = ordinal(month) + by;
  return `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, '0')}`;
}

/** "December 2026". */
export const monthLabel = (month: string) => `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;
/** "Dec". */
export const shortMonth = (month: string) => MONTHS[Number(month.slice(5, 7)) - 1].slice(0, 3);

const daysIn = (month: string) =>
  new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();

/** Days of `month` still to be lived, today included: 0 once it is over. */
export function daysLeft(month: string, today: string): number {
  const current = monthOf(today);
  if (month < current) return 0;
  return month > current ? daysIn(month) : daysIn(month) - Number(today.slice(8, 10)) + 1;
}

const hasLimit = (limit: number | undefined): limit is number => limit !== undefined && limit > 0;

/** Whole percent of the budget used, rounded down so that 79.9 never reads as 80; null without one. */
export function percentUsed(spent: number, limit: number | undefined): number | null {
  return hasLimit(limit) ? Math.floor((paise(spent) * 100) / paise(limit)) : null;
}

export type BudgetStatus = 'ok' | 'warn' | 'over';

/** `warn` from 80% of the limit, `over` from 100%. */
export function budgetStatus(spent: number, limit: number): BudgetStatus {
  if (!(limit > 0)) throw new Error('a budget must be more than nothing');
  if (paise(spent) >= paise(limit)) return 'over';
  return paise(spent) * 100 >= paise(limit) * 80 ? 'warn' : 'ok';
}

export type SafeToSpend =
  | { kind: 'no-budget' }
  | { kind: 'over' }
  | { kind: 'ended' }
  | { kind: 'amount'; amount: number };

/** What can be spent each remaining day without passing the budget, in whole rupees, rounded down. */
export function safeToSpend(limit: number | undefined, spent: number, days: number): SafeToSpend {
  if (!hasLimit(limit)) return { kind: 'no-budget' };
  const left = paise(limit) - paise(spent);
  if (left <= 0) return { kind: 'over' };
  if (days <= 0) return { kind: 'ended' };
  return { kind: 'amount', amount: Math.floor(left / days / 100) };
}

export type CategorySpend = { category: string; amount: number };

/** The month's expenses by category, biggest first. Categories with nothing are left out. */
export function categorySpend(rows: Spend[], month: string): CategorySpend[] {
  const sums = new Map<string, number>();
  for (const row of rows.filter(inMonth(month))) {
    if (row.kind !== 'expense') continue;
    // A split entry counts under each of its parts' categories.
    for (const part of partsOf(row)) sums.set(part.category, (sums.get(part.category) ?? 0) + paise(part.amount));
  }
  return [...sums]
    .filter(([, sum]) => sum > 0)
    .map(([category, sum]) => ({ category, amount: sum / 100 }))
    .sort((a, b) => b.amount - a.amount || a.category.localeCompare(b.category));
}

/**
 * Whole percentages that add up to exactly 100 (largest remainder: each is rounded down, and the
 * points left over go to the ones that lost most by it).
 */
export function shares(values: number[]): number[] {
  const total = values.reduce((sum, value) => sum + value, 0);
  if (!(total > 0)) return values.map(() => 0);
  const exact = values.map((value) => (value * 100) / total);
  const result = exact.map(Math.floor);
  let left = 100 - result.reduce((sum, value) => sum + value, 0);
  const byRemainder = exact
    .map((value, index) => ({ index, rest: value - result[index] }))
    .sort((a, b) => b.rest - a.rest || a.index - b.index);
  for (let at = 0; left > 0; at += 1, left -= 1) result[byRemainder[at].index] += 1;
  return result;
}

/** The palette in order, going round again; the last slice never matches the first it touches. */
export function sliceColours(count: number, palette: readonly string[]): string[] {
  return Array.from({ length: count }, (_, index) => {
    const meetsFirst = index === count - 1 && index > 0 && index % palette.length === 0;
    return palette[(meetsFirst ? Math.floor(palette.length / 2) : index) % palette.length];
  });
}

/**
 * Six months for the trend chart, oldest first. They end with the current month while the chosen
 * one is among them, and with the chosen month when it is further back.
 */
export function trendMonths(selected: string, current: string): string[] {
  const end = ordinal(selected) > ordinal(current) - TREND_MONTHS ? current : selected;
  return Array.from({ length: TREND_MONTHS }, (_, index) => shiftMonth(end, index - TREND_MONTHS + 1));
}

export function monthlyTrend(rows: Spend[], months: string[]): { month: string; expense: number }[] {
  return months.map((month) => ({ month, expense: totals(rows.filter(inMonth(month))).expense }));
}

/**
 * Average spend per month in whole rupees. Months before the very first entry are not counted (the
 * app was not in use); empty months after it are. Null when none of the months can be counted.
 */
export function monthlyAverage(rows: Spend[], months: string[]): { amount: number; months: number } | null {
  if (rows.length === 0) return null;
  const first = rows.reduce((min, row) => (row.occurred_on < min ? row.occurred_on : min), rows[0].occurred_on);
  const counted = monthlyTrend(rows, months.filter((month) => month >= monthOf(first)));
  if (counted.length === 0) return null;
  const sum = counted.reduce((total, { expense }) => total + paise(expense), 0);
  return { amount: Math.round(sum / counted.length / 100), months: counted.length };
}

/** 0 to 1. */
export function goalProgress(saved: number, target: number): number {
  return target > 0 ? Math.min(1, Math.max(0, saved / target)) : 0;
}

export type MonthlyNeeded =
  | { kind: 'done' }
  | { kind: 'no-date' }
  | { kind: 'passed' }
  | { kind: 'amount'; amount: number; months: number };

/**
 * What has to go aside each month to reach the goal by its date: what is left, over the calendar
 * months from this one to the date's, both counted, rounded up to whole rupees.
 */
export function monthlyNeeded(
  goal: { target: number; saved: number; target_date: string | null },
  today: string,
): MonthlyNeeded {
  const left = paise(goal.target) - paise(goal.saved);
  if (left <= 0) return { kind: 'done' };
  if (!goal.target_date) return { kind: 'no-date' };
  if (goal.target_date < today) return { kind: 'passed' };
  const months = ordinal(monthOf(goal.target_date)) - ordinal(monthOf(today)) + 1;
  return { kind: 'amount', amount: Math.ceil(left / months / 100), months };
}

export type DueAlert = { category: string; status: 'warn' | 'over'; keys: string[] };

/**
 * The alerts this month's spending calls for and that have not been given. `sent` holds
 * `category:status` keys for this month. "Over" covers the warning too, so it is never followed
 * by one.
 */
export function dueAlerts(budgets: Budget[], rows: Spend[], month: string, sent: string[]): DueAlert[] {
  const spending = categorySpend(rows, month);
  const total = totals(rows.filter(inMonth(month))).expense;
  return budgets.flatMap(({ category, monthly_limit }) => {
    if (!(monthly_limit > 0)) return [];
    const spent = category === OVERALL ? total : (spending.find((s) => s.category === category)?.amount ?? 0);
    const status = budgetStatus(spent, monthly_limit);
    if (status === 'ok' || sent.includes(`${category}:${status}`)) return [];
    const keys = status === 'over' ? [`${category}:over`, `${category}:warn`] : [`${category}:warn`];
    return [{ category, status, keys }];
  });
}
