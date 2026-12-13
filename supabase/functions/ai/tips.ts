// The parts of a saving tip that must not be left to the model. Where the biggest lever is, the
// comparison with last month and the wording of the estimate are worked out here from the totals the
// app sent; the model only offers an action, a rough range and perhaps a budget, and any amount it
// writes into its action is taken out, so a tip cannot hand the user their own figures back.

export const EXPENSE_CATEGORIES = [
  'Food',
  'Transport',
  'Bills',
  'Shopping',
  'Health',
  'Education',
  'Entertainment',
  'Rent',
  'Savings',
  'Other',
];

export const MAX_TIPS = 3;
const ACTION_MAX = 160;
const OVERALL = 'Overall';

type Totals = Record<string, number>;
type Lever = {
  category: string;
  /** The fuller of the two months: the running one is not over yet. */
  monthly: number;
  /** Against the same days of last month; absent when there is nothing to compare with. */
  change?: number;
};
export type Tip = { text: string; category: string; limit?: number };

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

/** Spending per known category. Saving less is not a saving, so Savings is left out. */
const totals = (value: unknown): Totals =>
  Object.fromEntries(
    Object.entries(record(value)).filter(
      (entry): entry is [string, number] =>
        entry[0] !== 'Savings' &&
        EXPENSE_CATEGORIES.includes(entry[0]) &&
        typeof entry[1] === 'number' &&
        Number.isFinite(entry[1]) &&
        entry[1] > 0,
    ),
  );

const sum = (of: Totals) => Object.values(of).reduce((all, amount) => all + amount, 0);
const paiseOff = (a: number, b: number) => (Math.round(a * 100) - Math.round(b * 100)) / 100;

function read(input: unknown) {
  const now = totals(record(record(input).thisMonth).spentByCategory);
  const last = record(record(input).lastMonth);
  const before = totals(last.spentByCategory);
  // An app from before this sends no same-day figures: a part month is never set against a whole.
  const byDay = last.spentByThisDay === undefined ? undefined : totals(last.spentByThisDay);
  const lever = (category: string, spent: number, past: number, soFar?: number): Lever => ({
    category,
    monthly: Math.max(spent, past),
    ...(sum(before) > 0 && soFar !== undefined ? { change: paiseOff(spent, soFar) } : {}),
  });

  const levers = [...new Set([...Object.keys(now), ...Object.keys(before)])]
    .map((c) => lever(c, now[c] ?? 0, before[c] ?? 0, byDay && (byDay[c] ?? 0)))
    // Rent is last: it is rarely something a person can change this week.
    .sort((a, b) =>
      Number(a.category === 'Rent') - Number(b.category === 'Rent') || b.monthly - a.monthly
    );
  const overall = lever(OVERALL, sum(now), sum(before), byDay && sum(byDay));
  return { levers, overall, now, hasLast: sum(before) > 0 };
}

/** What the model is given: the input, plus the levers worked out for it. */
export function withLevers(input: unknown): unknown {
  return { ...record(input), levers: read(input).levers };
}

const rupees = (amount: number) => `₹${Math.round(amount).toLocaleString('en-IN')}`;

function comparison(lever: Lever, spentNow: number, hasLast: boolean): string {
  if (!hasLast) return 'Pichhle mahine ka data nahi hai, isliye tulna nahi.';
  if (lever.change === undefined) return '';
  // All of it is new: the difference would only be this month's total again.
  if (lever.change > 0 && Math.round(lever.change * 100) === Math.round(spentNow * 100)) {
    return 'Pichhle mahine is tareekh tak yeh kharch nahi tha.';
  }
  if (Math.round(lever.change) === 0) return 'Pichhle mahine isi tareekh tak jitna hi chal raha hai.';
  return `Pichhle mahine isi tareekh tak se ${rupees(Math.abs(lever.change))} ${
    lever.change > 0 ? 'zyada' : 'kam'
  }.`;
}

const AMOUNT = /₹|\binr\b|\brs\.?\s*\d|\brupa?[iy]|\brupee|\d[\d,]{2,}|\d\s*(k|hazaa?r|lakh)\b/i;

/** The action without any sentence that quotes money, on one line. */
function actionOf(value: unknown): string {
  if (typeof value !== 'string') return '';
  const kept = value
    .replace(/\s+/g, ' ')
    .trim()
    .split(/(?<=[.!?।])\s+/)
    .filter((sentence) => !AMOUNT.test(sentence))
    .join(' ');
  if (!kept || kept.length > ACTION_MAX) return '';
  return /[.!?।]$/.test(kept) ? kept : `${kept}.`;
}

/**
 * A rough range in round figures, never one precise number and never more than half of what is
 * spent: one habit does not save more than that.
 */
function savingRange(a: unknown, b: unknown, monthly: number): [number, number] | null {
  if (typeof a !== 'number' || typeof b !== 'number' || !(a > 0) || !(b > 0)) return null;
  let low = Math.min(a, b);
  let high = Math.max(a, b);
  if (low === high) [low, high] = [low * 0.75, high * 1.25];
  high = Math.min(high, monthly / 2);
  low = Math.min(low, high * 0.75);
  const step = high >= 1000 ? 100 : high >= 200 ? 50 : 10;
  const from = Math.max(step, Math.floor(low / step) * step);
  const to = Math.floor(high / step) * step;
  return to > from ? [from, to] : null;
}

/** Throws when the model's answer is not a list; drops a tip that brings nothing new. */
export function buildTips(raw: unknown, input: unknown): { tips: Tip[] } {
  const offered = record(raw).tips;
  if (!Array.isArray(offered)) throw new Error('not a list of tips');
  const { levers, overall, now, hasLast } = read(input);
  const budgets = record(record(input).budgets);
  const ranked = [...levers, overall];
  const made = new Map<string, Tip>();

  for (const item of offered.map(record)) {
    const lever = ranked.find(({ category }) => category === item.category);
    if (!lever || made.has(lever.category)) continue;
    const { category, monthly } = lever;
    const action = actionOf(item.action);
    const range = savingRange(item.saveLow, item.saveHigh, monthly);
    if (!action || !range) continue;

    const head = category === OVERALL
      ? 'Poore mahine par:'
      : category === levers[0]?.category
      ? `Sabse bada mauka ${category} mein hai.`
      : `${category}:`;
    const spentNow = category === OVERALL ? sum(now) : now[category] ?? 0;
    const estimate = `Andaaza: ${rupees(range[0])}–${range[1].toLocaleString('en-IN')} mahine ki bachat.`;
    const text = [head, action, comparison(lever, spentNow, hasLast), estimate]
      .filter(Boolean)
      .join(' ');

    const limit = typeof item.limit === 'number' ? Math.round(item.limit) : 0;
    const useful = limit > 0 && limit <= monthly && limit !== budgets[category];
    made.set(category, useful ? { text, category, limit } : { text, category });
  }

  const tips = ranked.flatMap(({ category }) => made.get(category) ?? []).slice(0, MAX_TIPS);
  return { tips };
}
