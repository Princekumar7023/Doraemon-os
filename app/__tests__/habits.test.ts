import {
  activeStats,
  bestStreak,
  computeStreak,
  daySummary,
  inLongRun,
  monthProgress,
  monthWeeks,
  shiftMonth,
  situationOf,
  type Habit,
  type HabitLog,
  type Situation,
} from '@/features/habits/logic';
import { bankOf, LINES, pickLine } from '@/features/habits/motivation';

const TODAY = '2026-12-14';

describe('computeStreak', () => {
  it('counts back from today, or from yesterday while today is still open', () => {
    expect(computeStreak(['2026-12-12', '2026-12-11', '2026-12-10'], '2026-12-12')).toBe(3);
    expect(computeStreak(['2026-12-11', '2026-12-10'], '2026-12-12')).toBe(2);
    expect(computeStreak(['2026-12-12', '2026-12-10'], '2026-12-12')).toBe(1);
    expect(computeStreak([], '2026-12-12')).toBe(0);
    expect(computeStreak(['2026-12-12', '2026-12-12'], '2026-12-12')).toBe(1);
  });

  it('crosses month and year ends', () => {
    expect(computeStreak(['2027-01-01', '2026-12-31', '2026-12-30'], '2027-01-01')).toBe(3);
  });

  it('finds the best run anywhere', () => {
    expect(bestStreak(['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-09'])).toBe(3);
    expect(bestStreak([])).toBe(0);
  });
});

const habit = (id: string, over: Partial<Habit> = {}): Habit => ({
  id,
  name: id,
  icon: 'barbell',
  remind_time: null,
  archived_at: null,
  created_at: '2026-12-01T00:00:00Z',
  ...over,
});
const logs = (habitId: string, ...days: string[]): HabitLog[] => days.map((day) => ({ habit_id: habitId, day }));
const stats = (ticked: HabitLog[], habits = [habit('a')]) => activeStats(habits, ticked, TODAY);

describe('figures', () => {
  it('leaves archived habits out and counts the day', () => {
    const all = stats([...logs('a', TODAY, '2026-12-13')], [habit('a'), habit('b'), habit('c', { archived_at: 'x' })]);
    expect(all.map((one) => one.habit.id)).toEqual(['a', 'b']);
    expect(daySummary(all)).toEqual({ total: 2, done: 1, left: 1, bestCurrent: 2 });
    expect(all[0].week).toEqual([false, false, false, false, false, true, true]);
  });

  it('lays out a month from Monday, and measures it from the habit’s start', () => {
    const weeks = monthWeeks('2026-12');
    expect(weeks[0]).toEqual([null, '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
    expect(weeks.flat().filter(Boolean)).toHaveLength(31);
    expect(shiftMonth('2027-01', -1)).toBe('2026-12');
    expect(monthProgress(['2026-12-13', TODAY], '2026-12', TODAY, '2026-12-11')).toEqual({ done: 2, possible: 4 });
    expect(inLongRun(new Set(['2026-12-12', '2026-12-13', TODAY]), '2026-12-12')).toBe(true);
    expect(inLongRun(new Set(['2026-12-13', TODAY]), TODAY)).toBe(false);
  });

  it('knows which situation the day is in', () => {
    expect(situationOf(stats(logs('a', TODAY, '2026-12-13', '2026-12-12')), TODAY)).toEqual({ kind: 'milestone', reached: 3 });
    expect(situationOf(stats(logs('a', TODAY)), TODAY)).toEqual({ kind: 'allDone' });
    expect(situationOf(stats(logs('a', TODAY), [habit('a'), habit('b')]), TODAY)).toEqual({ kind: 'ordinary' });
    expect(situationOf(stats(logs('a', '2026-12-10', '2026-12-11')), TODAY)).toEqual({ kind: 'broken' });
    expect(situationOf(stats([]), TODAY)).toEqual({ kind: 'nudge' });
    expect(situationOf(stats(logs('a', '2026-12-13')), TODAY)).toEqual({ kind: 'nudge' });
  });
});

describe('motivation lines', () => {
  const situations: Situation[] = [
    { kind: 'allDone' },
    { kind: 'broken' },
    { kind: 'nudge' },
    { kind: 'ordinary' },
    ...([3, 7, 21, 30, 100] as const).map((reached) => ({ kind: 'milestone' as const, reached })),
  ];
  const every = Object.values(LINES).flat() as string[];

  it('has about sixty, each used once, without emoji or shouting', () => {
    expect(every.length).toBeGreaterThanOrEqual(60);
    expect(new Set(every).size).toBe(every.length);
    for (const line of every) expect(line).toMatch(/^[A-Za-z0-9 .,'?]+$/);
  });

  it('stays the same all day and changes the next, for every situation', () => {
    for (const situation of situations) {
      expect(LINES[bankOf(situation)].length).toBeGreaterThan(1);
      let before = '';
      for (let day = 0; day < 400; day += 1) {
        const date = new Date(Date.UTC(2026, 11, 1 + day)).toISOString().slice(0, 10);
        const line = pickLine(situation, date);
        expect(pickLine(situation, date)).toBe(line);
        expect(line).not.toBe(before);
        before = line;
      }
    }
  });
});
