/** The sums behind budgets, the Money screen's charts, the savings goal and the alerts. */
import {
  budgetStatus,
  categorySpend,
  daysLeft,
  dueAlerts,
  goalProgress,
  monthLabel,
  monthlyAverage,
  monthlyNeeded,
  monthlyTrend,
  monthOf,
  OVERALL,
  percentUsed,
  safeToSpend,
  shares,
  shiftMonth,
  sliceColours,
  trendMonths,
} from '@/features/budgets/logic';
import { todayIST } from '@/lib/dates';

const spent = (occurred_on: string, amount: number, category = 'Food') => ({
  kind: 'expense' as const,
  amount,
  category,
  occurred_on,
});
const earned = (occurred_on: string, amount: number) => ({
  kind: 'income' as const,
  amount,
  category: 'Salary',
  occurred_on,
});

describe('months', () => {
  it('rolls over the year in both directions', () => {
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-03', -5)).toBe('2025-10');
  });

  it('follows India, not UTC, at the edge of a month', () => {
    // 00:30 IST on 1 December is still 30 November in UTC.
    expect(monthOf(todayIST(new Date('2026-11-30T19:00:00Z')))).toBe('2026-12');
    expect(monthOf(todayIST(new Date('2026-11-30T18:29:00Z')))).toBe('2026-11');
  });

  it('names a month', () => {
    expect(monthLabel('2026-12')).toBe('December 2026');
  });

  it('counts the days left, today included', () => {
    expect(daysLeft('2026-12', '2026-12-01')).toBe(31);
    expect(daysLeft('2026-12', '2026-12-31')).toBe(1);
    expect(daysLeft('2028-02', '2028-02-28')).toBe(2);
    expect(daysLeft('2026-02', '2026-02-28')).toBe(1);
  });

  it('has no days left in a month that is over', () => {
    expect(daysLeft('2026-11', '2026-12-01')).toBe(0);
  });
});

describe('budget use', () => {
  it('gives the whole percent used, never rounded up into a warning', () => {
    expect(percentUsed(799.9, 1000)).toBe(79);
    expect(percentUsed(800, 1000)).toBe(80);
    expect(percentUsed(1500, 1000)).toBe(150);
    expect(percentUsed(0, 1000)).toBe(0);
    // 0.1 + 0.2 is 30 paise, exactly 100%.
    expect(percentUsed(0.1 + 0.2, 0.3)).toBe(100);
  });

  it('has no percent without a budget, or with a budget of nothing', () => {
    expect(percentUsed(100, undefined)).toBeNull();
    expect(percentUsed(100, 0)).toBeNull();
  });

  it.each([
    [0, 'ok'],
    [79, 'ok'],
    [79.99, 'ok'],
    [80, 'warn'],
    [99.99, 'warn'],
    [100, 'over'],
    [150, 'over'],
  ])('of 100, %s spent is %s', (amount, status) => {
    expect(budgetStatus(amount, 100)).toBe(status);
  });

  it('refuses a limit of nothing', () => {
    expect(() => budgetStatus(1, 0)).toThrow();
    expect(() => budgetStatus(1, -5)).toThrow();
  });
});

describe('safe to spend', () => {
  it('shares what is left between the days left, in whole rupees rounded down', () => {
    expect(safeToSpend(10000, 1000, 7)).toEqual({ kind: 'amount', amount: 1285 });
    expect(safeToSpend(10000, 9999.5, 1)).toEqual({ kind: 'amount', amount: 0 });
  });

  it('says there is no budget', () => {
    expect(safeToSpend(undefined, 500, 10)).toEqual({ kind: 'no-budget' });
    expect(safeToSpend(0, 500, 10)).toEqual({ kind: 'no-budget' });
  });

  it('says the budget is used up, at it and past it', () => {
    expect(safeToSpend(1000, 1000, 10)).toEqual({ kind: 'over' });
    expect(safeToSpend(1000, 1200, 10)).toEqual({ kind: 'over' });
    // Used up is the more useful thing to say even in a finished month.
    expect(safeToSpend(1000, 1200, 0)).toEqual({ kind: 'over' });
  });

  it('gives no daily figure with no days left, rather than dividing by nothing', () => {
    expect(safeToSpend(1000, 100, 0)).toEqual({ kind: 'ended' });
  });
});

describe('spending by category', () => {
  const rows = [
    spent('2026-12-01', 100.1),
    spent('2026-12-02', 200.2),
    spent('2026-12-03', 900, 'Rent'),
    spent('2026-11-30', 5000, 'Bills'),
    earned('2026-12-01', 50000),
  ];

  it("adds up the month's expenses only, biggest first", () => {
    expect(categorySpend(rows, '2026-12')).toEqual([
      { category: 'Rent', amount: 900 },
      { category: 'Food', amount: 300.3 },
    ]);
  });

  it('is empty for a month with no spending', () => {
    expect(categorySpend(rows, '2026-10')).toEqual([]);
  });

  it.each([
    [[1, 1, 1]],
    [[900, 300.3]],
    [[1, 1, 1, 1, 1, 1, 1]],
    [[99999, 1]],
    [[5]],
    [[33, 33, 34, 0.01]],
  ])('gives whole percentages of %p that add up to 100', (values) => {
    const result = shares(values);
    expect(result.reduce((a, b) => a + b, 0)).toBe(100);
    expect(result).toHaveLength(values.length);
    expect(result.every((n) => Number.isInteger(n) && n >= 0)).toBe(true);
  });

  it('gives nothing but zeros when nothing was spent', () => {
    expect(shares([])).toEqual([]);
    expect(shares([0, 0])).toEqual([0, 0]);
  });

  it('never puts the same colour on two neighbouring slices', () => {
    for (let count = 1; count <= 11; count += 1) {
      const colours = sliceColours(count, ['a', 'b', 'c', 'd', 'e', 'f']);
      expect(colours).toHaveLength(count);
      colours.forEach((colour, index) => {
        if (count > 1) expect(colour).not.toBe(colours[(index + 1) % count]);
      });
    }
  });
});

describe('the six-month trend', () => {
  it('ends at the current month while the chosen one is among the last six', () => {
    const six = ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'];
    expect(trendMonths('2026-12', '2026-12')).toEqual(six);
    expect(trendMonths('2026-07', '2026-12')).toEqual(six);
  });

  it('ends at the chosen month when that is further back', () => {
    expect(trendMonths('2026-02', '2026-12')).toEqual([
      '2025-09',
      '2025-10',
      '2025-11',
      '2025-12',
      '2026-01',
      '2026-02',
    ]);
  });

  const rows = [spent('2026-09-10', 300), spent('2026-12-01', 100), earned('2026-12-02', 999)];
  const months = trendMonths('2026-12', '2026-12');

  it('shows an empty month as zero', () => {
    // July to December.
    expect(monthlyTrend(rows, months).map((m) => m.expense)).toEqual([0, 0, 300, 0, 0, 100]);
  });

  it('averages from the first month with an entry, empty months between included', () => {
    // September to December: 400 over four months.
    expect(monthlyAverage(rows, months)).toEqual({ amount: 100, months: 4 });
  });

  it('counts every month once tracking began before the window', () => {
    expect(monthlyAverage([...rows, spent('2026-01-01', 1)], months)).toEqual({ amount: 67, months: 6 });
  });

  it('has no average with no entries', () => {
    expect(monthlyAverage([], months)).toBeNull();
    expect(monthlyAverage([spent('2027-01-01', 1)], months)).toBeNull();
  });
});

describe('the savings goal', () => {
  it('measures progress from 0 to 1', () => {
    expect(goalProgress(500, 1000)).toBe(0.5);
    expect(goalProgress(2000, 1000)).toBe(1);
    expect(goalProgress(-5, 1000)).toBe(0);
    expect(goalProgress(5, 0)).toBe(0);
  });

  const goal = { target: 12000, saved: 2000, target_date: '2027-03-15' };

  it('asks for a monthly amount, this month counted, rounded up', () => {
    // December to March is four months: 10,000 / 4.
    expect(monthlyNeeded(goal, '2026-12-13')).toEqual({ kind: 'amount', amount: 2500, months: 4 });
    expect(monthlyNeeded({ ...goal, saved: 1999 }, '2026-12-13')).toEqual({
      kind: 'amount',
      amount: 2501,
      months: 4,
    });
  });

  it('asks for all of it when the date is in this month, today included', () => {
    expect(monthlyNeeded({ ...goal, target_date: '2026-12-13' }, '2026-12-13')).toEqual({
      kind: 'amount',
      amount: 10000,
      months: 1,
    });
  });

  it('says when there is no date, the date has passed, or it is reached', () => {
    expect(monthlyNeeded({ ...goal, target_date: null }, '2026-12-13')).toEqual({ kind: 'no-date' });
    expect(monthlyNeeded({ ...goal, target_date: '2026-12-12' }, '2026-12-13')).toEqual({ kind: 'passed' });
    expect(monthlyNeeded({ ...goal, saved: 12000 }, '2026-12-13')).toEqual({ kind: 'done' });
  });
});

describe('which budget alerts are due', () => {
  const budgets = [
    { category: 'Food', monthly_limit: 100 },
    { category: OVERALL, monthly_limit: 1000 },
  ];
  const month = '2026-12';

  it('is none below 80%', () => {
    expect(dueAlerts(budgets, [spent('2026-12-01', 79)], month, [])).toEqual([]);
  });

  it('warns at 80% of a category, once', () => {
    const rows = [spent('2026-12-01', 80)];
    expect(dueAlerts(budgets, rows, month, [])).toEqual([
      { category: 'Food', status: 'warn', keys: ['Food:warn'] },
    ]);
    expect(dueAlerts(budgets, rows, month, ['Food:warn'])).toEqual([]);
  });

  it('says only "over" when both thresholds are crossed at once, and marks both', () => {
    expect(dueAlerts(budgets, [spent('2026-12-01', 120)], month, [])).toEqual([
      { category: 'Food', status: 'over', keys: ['Food:over', 'Food:warn'] },
    ]);
  });

  it('still says "over" after the warning', () => {
    expect(dueAlerts(budgets, [spent('2026-12-01', 100)], month, ['Food:warn'])).toEqual([
      { category: 'Food', status: 'over', keys: ['Food:over', 'Food:warn'] },
    ]);
    expect(dueAlerts(budgets, [spent('2026-12-01', 100)], month, ['Food:over', 'Food:warn'])).toEqual([]);
  });

  it('measures the overall budget against every category', () => {
    const rows = [spent('2026-12-01', 500, 'Rent'), spent('2026-12-02', 320, 'Bills')];
    expect(dueAlerts(budgets, rows, month, [])).toEqual([
      { category: OVERALL, status: 'warn', keys: ['Overall:warn'] },
    ]);
  });

  it('counts only the given month, and no income', () => {
    expect(dueAlerts(budgets, [spent('2026-11-30', 500), earned('2026-12-01', 5000)], month, [])).toEqual([]);
  });
});
