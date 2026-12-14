/** Home's sums and shapes: the chart, the rings, what counts as overdue, and India's day. */
import {
  barHeights,
  dailySpend,
  tasksOn,
  tasksTitle,
  weekDays,
  greeting,
  homeTasks,
  lastDays,
  longDate,
  ringArc,
  ringShare,
  shortDay,
  weekday,
} from '@/features/home/logic';
import type { Task } from '@/features/tasks/logic';
import { todayIST } from '@/lib/dates';
import { motion } from '@/theme/theme';

const task = (id: string, due_at: string | null, extra: Partial<Task> = {}): Task => ({
  id,
  title: id,
  notes: null,
  due_at,
  priority: 2,
  done_at: null,
  ...extra,
});

describe('bar heights', () => {
  it('gives the biggest day the full height and the rest their share', () => {
    expect(barHeights([0, 50, 100, 25], 80, 4)).toEqual([0, 40, 80, 20]);
  });

  it('keeps a very small day visible, and an empty day empty', () => {
    expect(barHeights([1, 100_000, 0], 72, 4)).toEqual([4, 72, 0]);
  });

  it('draws nothing when there is no spend at all', () => {
    expect(barHeights([0, 0, 0], 72, 4)).toEqual([0, 0, 0]);
    expect(barHeights([], 72, 4)).toEqual([]);
  });

  it('never goes past the top, or below nothing, for a bad number', () => {
    expect(barHeights([Number.NaN, -5, 10, Number.POSITIVE_INFINITY], 50, 4)).toEqual([0, 0, 50, 0]);
  });
});

describe('ring share and arc', () => {
  it.each([
    [0, 3000, 0],
    [1500, 3000, 0.5],
    [3000, 3000, 1],
    [4500, 3000, 1],
  ])('%p of %p fills %p of the ring', (value, goal, share) => {
    expect(ringShare(value, goal)).toBe(share);
  });

  it.each([
    [undefined, 3000],
    [100, undefined],
    [100, 0],
    [Number.NaN, 3000],
    [-10, 3000],
  ])('is empty with no data (%p of %p)', (value, goal) => {
    expect(ringShare(value, goal)).toBe(0);
  });

  it('turns a share into the length of the gap left in the circle', () => {
    const around = 2 * Math.PI * 50;
    expect(ringArc(0, 50)).toEqual({ around, gap: around });
    expect(ringArc(0.25, 50).gap).toBeCloseTo(around * 0.75);
    expect(ringArc(1, 50).gap).toBe(0);
    // Over the goal stays exactly full: no overflow past one turn.
    expect(ringArc(1.8, 50).gap).toBe(0);
  });
});

describe("the last seven days, in India's calendar", () => {
  it('ends today and runs oldest first, across a month and a year', () => {
    expect(lastDays('2027-01-02')).toEqual([
      '2026-12-27',
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ]);
  });

  it('starts from the India date, which is ahead of UTC just after midnight', () => {
    expect(lastDays(todayIST(new Date('2026-12-12T18:30:00Z'))).at(-1)).toBe('2026-12-13');
    expect(lastDays(todayIST(new Date('2026-12-12T18:29:59Z'))).at(-1)).toBe('2026-12-12');
  });

  it('adds only spending, in paise, on its own date', () => {
    const rows = [
      { kind: 'expense' as const, amount: 0.1, occurred_on: '2026-12-13' },
      { kind: 'expense' as const, amount: 0.2, occurred_on: '2026-12-13' },
      { kind: 'income' as const, amount: 5000, occurred_on: '2026-12-13' },
      { kind: 'expense' as const, amount: 40, occurred_on: '2026-12-12' },
      { kind: 'expense' as const, amount: 999, occurred_on: '2026-12-01' },
    ];
    expect(dailySpend(rows, ['2026-12-11', '2026-12-12', '2026-12-13'])).toEqual([0, 40, 0.3]);
  });
});

describe('the Today card', () => {
  const today = '2026-12-13';
  const lastMinuteOfYesterday = '2026-12-12T18:29:00Z';
  const midnightToday = '2026-12-12T18:30:00Z';
  const lastMinuteOfToday = '2026-12-13T18:29:00Z';
  const midnightTomorrow = '2026-12-13T18:30:00Z';
  const done = { done_at: '2026-12-13T02:00:00Z' };

  it("lists open tasks due today, and overdue ones first, by India's day", () => {
    const { open, overdue } = homeTasks(
      [
        task('today-early', midnightToday),
        task('today-late', lastMinuteOfToday),
        task('tomorrow', midnightTomorrow),
        task('yesterday', lastMinuteOfYesterday),
        task('no-date', null),
      ],
      today,
    );
    expect(open.map((item) => [item.task.id, item.overdue])).toEqual([
      ['yesterday', true],
      ['today-early', false],
      ['today-late', false],
    ]);
    expect(overdue).toBe(1);
  });

  it('counts done and total for tasks due today only', () => {
    const result = homeTasks(
      [
        task('a', midnightToday, done),
        task('b', lastMinuteOfToday),
        task('old-open', lastMinuteOfYesterday),
        task('old-done', lastMinuteOfYesterday, done),
        task('later', midnightTomorrow, done),
        task('no-date', null, done),
      ],
      today,
    );
    expect([result.done, result.total]).toEqual([1, 2]);
    expect(result.open.map((item) => item.task.id)).toEqual(['old-open', 'b']);
  });

  it('puts high priority first within overdue and within today', () => {
    const { open } = homeTasks(
      [
        task('t-low', midnightToday, { priority: 3 }),
        task('t-high', lastMinuteOfToday, { priority: 1 }),
        task('o-low', '2026-12-01T00:00:00Z', { priority: 3 }),
        task('o-high', lastMinuteOfYesterday, { priority: 1 }),
      ],
      today,
    );
    expect(open.map((item) => item.task.id)).toEqual(['o-high', 'o-low', 't-high', 't-low']);
  });

  it('has nothing to show with no tasks', () => {
    expect(homeTasks([], today)).toEqual({ open: [], overdue: 0, done: 0, total: 0 });
  });
});

describe('words for the day', () => {
  it.each([
    ['subah', 'Good morning'],
    ['dopahar', 'Good afternoon'],
    ['shaam', 'Good evening'],
    ['raat', 'Namaste'],
  ] as const)('greets in the %s', (part, words) => {
    expect(greeting(part)).toBe(words);
  });

  it('writes the date out', () => {
    expect(longDate('2026-12-13')).toBe('Sunday, 13 December');
    expect(longDate('2027-01-01')).toBe('Friday, 1 January');
    expect([weekday('2026-12-07'), shortDay('2026-12-07')]).toEqual(['Mon', '7 Dec']);
  });
});

describe('the entrance', () => {
  it('is over within 300 ms, counting the last of four tiles', () => {
    expect(3 * motion.home.stepMs + motion.home.enterMs).toBeLessThanOrEqual(300);
  });
});

describe('the week strip’s days', () => {
  it('runs Monday to Sunday around any day of the week', () => {
    const week = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'];
    expect(weekDays('2026-12-14')).toEqual(week);
    expect(weekDays('2026-12-20')).toEqual(week);
  });

  it.each([
    ['2026-12-15', 'Aaj ke kaam'],
    ['2026-12-16', 'Kal ke kaam'],
    ['2026-12-14', 'Beete kal ke kaam'],
    ['2026-12-17', 'Parso ke kaam'],
    ['2026-12-19', 'Saturday ke kaam'],
  ])('heads %s as "%s"', (day, title) => {
    expect(tasksTitle(day, '2026-12-15')).toBe(title);
  });

  it('lists a day’s tasks, the open ones first', () => {
    const task = (id: string, due_at: string, done_at: string | null = null) =>
      ({ id, title: id, due_at, done_at, priority: 2, notes: null }) as never;
    const rows = [task('done', '2026-12-16T03:00:00Z', '2026-12-15T00:00:00Z'), task('open', '2026-12-16T09:00:00Z'), task('other', '2026-12-18T09:00:00Z')];
    expect(tasksOn(rows, '2026-12-16').map((one) => one.id)).toEqual(['open', 'done']);
  });
});
