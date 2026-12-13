/** The briefing and learning card without their pictures: what goes in, what comes out, the cache. */
import { getOrCreateDaily, latestDaily } from '@/features/daily/cache';
import { briefingInput, isQuiet, looksJunk, sentenceCase, spendWord, usualDaily } from '@/features/daily/logic';
import { nextLearnPayload, RECENT_TITLES } from '@/features/daily/learn';
import { validateBriefing, validateLearnPayload, validateLearningCard } from '@/features/daily/validators';
import type { Transaction } from '@/features/money/logic';
import type { Task } from '@/features/tasks/logic';

import { createFakeDailyDb } from '../test-utils/fake-daily-db';

const mockDaily = createFakeDailyDb();
jest.mock('@/lib/supabase', () => ({
  supabase: { from: (name: 'daily_cache') => mockDaily.from(name) },
}));

const TODAY = '2026-12-14';
const spend = (occurred_on: string, amount: number, category = 'Food') =>
  ({ occurred_on, amount, category, kind: 'expense', note: '' }) as Transaction;
const task = (title: string, due_at: string | null, done_at: string | null = null) =>
  ({ id: title, title, due_at, done_at, priority: 2 }) as Task;

const BRIEFING = { lines: ['Aaj bank wala kaam pehle.'], nudge: 'Ek glass paani piyo.' };
const CARD = { topic: 'money', title: 'Compound interest', lines: ['Byaaj par byaaj.', 'Jaldi shuru karo.'] };

beforeEach(() => mockDaily.reset());

describe('getOrCreateDaily', () => {
  const opts = { validate: validateBriefing };

  it('makes one per kind and day, and again only when forced', async () => {
    const generate = jest.fn().mockResolvedValue(BRIEFING);
    await expect(getOrCreateDaily('briefing', TODAY, generate, opts)).resolves.toEqual(BRIEFING);
    await expect(getOrCreateDaily('briefing', TODAY, generate, opts)).resolves.toEqual(BRIEFING);
    expect(generate).toHaveBeenCalledTimes(1);

    await getOrCreateDaily('briefing', TODAY, generate, { ...opts, force: true });
    expect(generate).toHaveBeenCalledTimes(2);
    await getOrCreateDaily('briefing', '2026-12-15', generate, opts);
    expect(generate).toHaveBeenCalledTimes(3);
    expect(mockDaily.rows).toHaveLength(2);
  });

  it('makes a new one over a stored one it cannot read', async () => {
    mockDaily.rows.push({ kind: 'briefing', day: TODAY, payload: { greeting: 'old shape' } });
    const generate = jest.fn().mockResolvedValue(BRIEFING);
    await expect(getOrCreateDaily('briefing', TODAY, generate, opts)).resolves.toEqual(BRIEFING);
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it('still gives what was made when it cannot be stored', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    mockDaily.writeError = { message: 'no', code: '42501' };
    await expect(getOrCreateDaily('briefing', TODAY, async () => BRIEFING, opts)).resolves.toEqual(BRIEFING);
  });

  it('fails when the cache cannot be read, without calling the AI', async () => {
    mockDaily.error = { message: 'TypeError: Network request failed', code: '' };
    const generate = jest.fn();
    await expect(getOrCreateDaily('briefing', TODAY, generate, opts)).rejects.toBe(mockDaily.error);
    expect(generate).not.toHaveBeenCalled();
  });

  it('finds the newest row of a kind', async () => {
    mockDaily.rows.push(
      { kind: 'learning_card', day: '2026-12-10', payload: 'old' },
      { kind: 'learning_card', day: '2026-12-13', payload: 'new' },
    );
    await expect(latestDaily('learning_card')).resolves.toBe('new');
  });
});

describe('validators', () => {
  it('keeps at most three briefing lines and needs a nudge', () => {
    expect(validateBriefing({ lines: ['a', 'b', 'c', 'd', 'e'], nudge: 'n' })).toEqual({
      lines: ['a', 'b', 'c'],
      nudge: 'n',
    });
    for (const bad of [null, {}, { lines: 'x', nudge: 'n' }, { lines: [], nudge: 'n' }, { lines: ['a', 2], nudge: 'n' }, { lines: ['a'] }]) {
      expect(validateBriefing(bad)).toBeNull();
    }
  });

  it('needs a topic, a title and two or three lines for a card', () => {
    expect(validateLearningCard({ ...CARD, lines: ['a', 'b', 'c', 'd'], extra: 1 })).toEqual({
      ...CARD,
      lines: ['a', 'b', 'c'],
    });
    expect(validateLearningCard({ title: 'a' })).toBeNull();
    expect(validateLearningCard({ ...CARD, lines: ['only one'] })).toBeNull();
    expect(validateLearnPayload({ card: CARD, recent: ['x', 3] })).toEqual({ card: CARD, recent: ['x'] });
  });

  it('remembers the last seven titles, newest first, to send next time', () => {
    const recent = ['1', '2', '3', '4', '5', '6', '7'];
    const next = nextLearnPayload(CARD, recent);
    expect(next.recent).toHaveLength(RECENT_TITLES);
    expect(next.recent).toEqual(['Compound interest', '1', '2', '3', '4', '5', '6']);
  });
});

describe('what the briefing is told', () => {
  it('compares spending with a usual day, from the first day there is', () => {
    expect(usualDaily([], TODAY)).toBeNull();
    // Today's own spending is not "usual".
    expect(usualDaily([spend(TODAY, 500)], TODAY)).toBeNull();
    expect(usualDaily([spend('2026-12-12', 300), spend('2026-12-13', 100)], TODAY)).toBe(200);
    expect(usualDaily([spend('2026-12-13', 100), spend('2026-10-01', 9000)], TODAY)).toBe(100);
    expect([spendWord(0, 200), spendWord(100, 200), spendWord(210, 200), spendWord(400, 200)]).toEqual([
      'kuch nahi',
      'usual se kam',
      'usual jaisa',
      'usual se zyada',
    ]);
    expect(spendWord(50, null)).toBeNull();
  });

  const nothing = { tasks: [], transactions: [], water: [], meals: [], today: TODAY, part: 'subah' as const };
  const goals = { water_goal_ml: 3000, calorie_goal: 2000 };

  it('gets today and overdue tasks, yesterday and the month, water and calories', () => {
    const input = briefingInput({
      ...nothing,
      goals,
      budgetUsed: 40,
      tasks: [
        task('Bank', '2026-12-14T11:30:00Z'),
        task('Rent', '2026-12-12T11:30:00Z'),
        task('Gym', '2026-12-14T02:00:00Z', '2026-12-14T03:00:00Z'),
        task('Later', '2026-12-20T05:00:00Z'),
      ],
      transactions: [spend('2026-12-13', 200), spend('2026-12-13', 50, 'Transport'), spend('2026-12-02', 1000, 'Bills')],
      water: [{ id: 'w', ml: 250, logged_at: '2026-12-14T03:00:00Z' }],
    });
    expect(input.tasks).toEqual({ today: ['Bank'], overdue: ['Rent'], doneToday: 1 });
    expect(input.money).toMatchObject({
      yesterdaySpent: 250,
      yesterdayTopCategory: 'Food',
      monthSpent: 1250,
      monthTopCategory: 'Bills',
      monthBudgetUsedPercent: 40,
    });
    expect(input.water).toEqual({ drunkMl: 250, goalMl: 3000 });
    expect(input.calories).toEqual({ eaten: 0, goal: 2000 });
    expect(JSON.stringify(input)).not.toContain('habit');
    expect(isQuiet(input)).toBe(false);
  });

  it('knows a day with nothing in it', () => {
    expect(isQuiet(briefingInput({ ...nothing, goals, budgetUsed: null }))).toBe(true);
    // A task for another day is not something for today.
    const later = briefingInput({ ...nothing, goals, budgetUsed: null, tasks: [task('x', '2026-12-30T05:00:00Z')] });
    expect(isQuiet(later)).toBe(true);
  });

  it('sends habits as counts, and only when there are any', () => {
    const base = { ...nothing, goals, budgetUsed: null };
    const habits = { total: 3, leftToday: 2, bestStreak: 5 };
    const input = briefingInput({ ...base, habits });
    expect(input.habits).toEqual(habits);
    expect(isQuiet(input)).toBe(false);
    const none = briefingInput({ ...base, habits: { total: 0, leftToday: 0, bestStreak: 0 } });
    expect(none.habits).toBeUndefined();
    expect(isQuiet(none)).toBe(true);
  });
});

describe('words on the daily cards', () => {
  it('puts a Title Case heading in sentence case and leaves the rest', () => {
    expect(sentenceCase('Compound Interest Ki Taakat')).toBe('Compound interest ki taakat');
    expect(sentenceCase('UPI Se Paisa: Safe Kaise Rahein')).toBe('UPI se paisa: Safe kaise rahein');
    expect(sentenceCase('Money Habits in India')).toBe('Money habits in India');
    expect(sentenceCase('Paise ka 50-30-20 rule')).toBe('Paise ka 50-30-20 rule');
    expect(sentenceCase('Why India matters')).toBe('Why India matters');
  });

  it('spots titles that are only try-outs', () => {
    for (const junk of ['test', 'Test 2', 'asdfgh', 'aaaa', 'xyz', 'hi', '12']) expect(looksJunk(junk)).toBe(true);
    for (const real of ['Gym', 'DBMS revision', 'Bank jana', 'Test series dena hai', 'बिल भरना']) {
      expect(looksJunk(real)).toBe(false);
    }
  });
});
