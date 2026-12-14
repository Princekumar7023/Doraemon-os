/**
 * The sums behind the merchants, the category trends, the spend calendar and the top expenses. All
 * from the app's own rows, added in paise. No AI.
 */
import { shiftMonth } from '@/features/budgets/logic';

import type { Transaction } from './logic';
import { partsOf } from './split';

type Row = Pick<Transaction, 'kind' | 'amount' | 'category' | 'note' | 'occurred_on' | 'splits'>;

const paise = (rupees: number) => Math.round(Number(rupees) * 100);
const spentIn = <T extends Pick<Row, 'kind' | 'occurred_on'>>(rows: T[], month: string) =>
  rows.filter((row) => row.kind === 'expense' && row.occurred_on.startsWith(`${month}-`));

// Numbers, separators and "(2)" at the end: "Zomato 4521" and "zomato 2" are both Zomato.
const TAIL = /(?:[\d\s#\-_.,:/]|\(\d+\))+$/;

/** A description without a trailing number; one that is nothing but numbers is kept as it is. */
export function merchantName(note: string): string {
  const words = note.replace(/\s+/g, ' ').trim();
  const tail = TAIL.exec(words)?.[0] ?? '';
  const cut = /\d/.test(tail) ? words.slice(0, words.length - tail.length) : words;
  return cut || words;
}

export type Merchant<T> = { key: string; name: string; count: number; total: number; rows: T[] };

/**
 * Where the month's money went, by description, biggest first. Entries with no description are
 * left out. The name is written as in the newest entry (rows come newest first).
 */
export function topMerchants<T extends Row>(rows: T[], month: string, limit = 10): Merchant<T>[] {
  const found = new Map<string, { name: string; sum: number; rows: T[] }>();
  for (const row of spentIn(rows, month)) {
    const name = merchantName(row.note ?? '');
    if (!name) continue;
    const key = name.toLowerCase();
    const one = found.get(key) ?? { name, sum: 0, rows: [] };
    one.sum += paise(row.amount);
    one.rows.push(row);
    found.set(key, one);
  }
  return [...found]
    .map(([key, { name, sum, rows: own }]) => ({ key, name, count: own.length, total: sum / 100, rows: own }))
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name))
    .slice(0, limit);
}

export const TREND_POINTS = 6;

/** The six months ending with `month`, oldest first. */
export const sixMonths = (month: string) =>
  Array.from({ length: TREND_POINTS }, (_, index) => shiftMonth(month, index - TREND_POINTS + 1));

/** What one category took in each of those months; a split entry counts by its parts. */
export function categoryTrend(rows: Row[], category: string, months: string[]): number[] {
  return months.map((month) => {
    let sum = 0;
    for (const row of spentIn(rows, month)) {
      for (const part of partsOf(row)) {
        if (part.category === category) sum += paise(part.amount);
      }
    }
    return sum / 100;
  });
}

/**
 * The category in the month before, to set against `month`. A month still running is compared with
 * the same days of the last one; otherwise every first week would read as "down".
 */
export function lastMonthSpend(rows: Row[], category: string, month: string, today: string): number {
  const before = shiftMonth(month, -1);
  const counted =
    month === today.slice(0, 7) ? rows.filter((row) => row.occurred_on.slice(8) <= today.slice(8)) : rows;
  return categoryTrend(counted, category, [before])[0];
}

export type Change = { direction: 'up' | 'down' | 'same'; text: string };

/** Always says up, down or same in words; null when there was nothing in either month. */
export function monthChange(now: number, before: number): Change | null {
  if (paise(now) === 0 && paise(before) === 0) return null;
  if (paise(now) === paise(before)) return { direction: 'same', text: 'Same as last month' };
  const direction = paise(now) > paise(before) ? 'up' : 'down';
  const word = direction === 'up' ? 'Up' : 'Down';
  if (paise(before) === 0) return { direction, text: `${word}, pichhle mahine kuch nahi` };
  const percent = Math.round((Math.abs(paise(now) - paise(before)) * 100) / paise(before));
  return { direction, text: `${word} ${percent === 0 ? '<1' : percent}% vs last month` };
}

/** Spending on each day of the month that had any. */
export function daySpend(rows: Row[], month: string): Map<string, number> {
  const sums = new Map<string, number>();
  for (const row of spentIn(rows, month)) {
    sums.set(row.occurred_on, (sums.get(row.occurred_on) ?? 0) + paise(row.amount));
  }
  return new Map([...sums].map(([day, sum]) => [day, sum / 100]));
}

export const HEAT_STEPS = 5;

/** 0 for nothing, else 1 to 5 against the month's biggest day. */
export function heatLevel(amount: number, most: number): number {
  if (!(amount > 0) || !(most > 0)) return 0;
  return Math.min(HEAT_STEPS, Math.ceil((amount * HEAT_STEPS) / most));
}

/** The month's biggest single expenses; a split one counts whole. */
export function topExpenses<T extends Row>(rows: T[], month: string, count = 3): T[] {
  return [...spentIn(rows, month)].sort((a, b) => Number(b.amount) - Number(a.amount)).slice(0, count);
}
