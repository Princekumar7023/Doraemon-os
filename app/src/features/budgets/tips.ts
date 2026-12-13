/**
 * AI saving suggestions. Only category totals and budget figures for this month and the last are
 * sent: no notes, no names, no income. The answer is untrusted and only ever proposes.
 */
import { useQuery } from '@tanstack/react-query';

import type { Transaction } from '@/features/money/logic';
import { MAX_AMOUNT } from '@/features/money/validators';
import { callAi } from '@/lib/ai';

import { BUDGET_CATEGORIES, categorySpend, monthOf, shiftMonth, type Budget } from './logic';

export type Tip = {
  text: string;
  /** An expense category, or "Overall". */
  category?: string;
  /** A monthly limit it suggests for that category, in whole rupees. */
  limit?: number;
};

const MAX_TIPS = 5;
const TEXT_MAX = 200;

export function tipsInput(rows: Transaction[], budgets: Budget[], today: string) {
  const month = monthOf(today);
  const spent = (of: string) => ({
    month: of,
    spentByCategory: Object.fromEntries(categorySpend(rows, of).map(({ category, amount }) => [category, amount])),
  });
  return {
    today,
    thisMonth: spent(month),
    lastMonth: spent(shiftMonth(month, -1)),
    budgets: Object.fromEntries(budgets.map(({ category, monthly_limit }) => [category, monthly_limit])),
  };
}

export type TipsInput = ReturnType<typeof tipsInput>;

export const hasSpending = ({ thisMonth, lastMonth }: TipsInput) =>
  [thisMonth, lastMonth].some(({ spentByCategory }) => Object.keys(spentByCategory).length > 0);

function toTip(raw: unknown): Tip | null {
  // A plain string is what the function answered before it offered budgets.
  const item = typeof raw === 'string' ? { text: raw } : (raw as Record<string, unknown> | null);
  if (!item || typeof item.text !== 'string') return null;
  const text = Array.from(item.text.trim()).slice(0, TEXT_MAX).join('');
  if (!text) return null;
  const { category, limit } = item as Record<string, unknown>;
  if (typeof category !== 'string' || !BUDGET_CATEGORIES.includes(category as never)) return { text };
  const whole = typeof limit === 'number' ? Math.round(limit) : 0;
  return whole > 0 && whole <= MAX_AMOUNT ? { text, category, limit: whole } : { text, category };
}

/** Throws when the answer is not a list at all; drops what cannot be shown. */
export function validateTips(raw: unknown): Tip[] {
  const tips = (raw as { tips?: unknown } | null)?.tips;
  if (!Array.isArray(tips)) throw new Error('not a list of tips');
  return tips.map(toTip).filter((tip) => tip !== null).slice(0, MAX_TIPS);
}

/**
 * Asked for only by `refetch`, so no request is spent unasked. The answer stays for the month
 * while the app is running.
 */
export const useTips = (input: TipsInput) =>
  useQuery({
    queryKey: ['saving_tips', input.thisMonth.month],
    queryFn: () => callAi('saving_tips', input, validateTips),
    enabled: false,
    retry: false,
    gcTime: Infinity,
  });
