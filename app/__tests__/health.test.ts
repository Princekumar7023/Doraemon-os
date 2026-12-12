import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import {
  istTime,
  newestFirst,
  parseCalories,
  parseGoal,
  parseWaterMl,
  percent,
  sumToday,
} from '@/features/health/logic';
import { cleanDescription, validateMealEstimate } from '@/features/health/validators';
import { istClock } from '@/lib/dates';

const estimate = (...calories: unknown[]) => ({
  items: calories.map((value, i) => ({ name: `item ${i + 1}`, calories: value })),
  total: 100,
});

describe('validateMealEstimate', () => {
  it('rejects a negative item', () => {
    expect(validateMealEstimate({ items: [{ name: 'roti', calories: -1 }], total: 80 })).toBeNull();
  });

  it('adds up the items and ignores the total the model sent', () => {
    expect(
      validateMealEstimate({
        items: [
          { name: 'dal', calories: 150 },
          { name: 'roti', calories: 100 },
        ],
        total: 9999,
      }),
    ).toEqual({
      items: [
        { name: 'dal', calories: 150 },
        { name: 'roti', calories: 100 },
      ],
      total: 250,
    });
  });

  it('does not need the model to send a total at all', () => {
    expect(validateMealEstimate({ items: [{ name: 'chai', calories: 90 }] })?.total).toBe(90);
  });

  it.each([
    ['a total over 5000', estimate(3000, 2001)],
    ['a total of 0', estimate(0, 0)],
    ['an item over 3000', estimate(3001)],
    ['a fraction', estimate(120.5)],
    ['a number as text', estimate('120')],
    ['a missing number', estimate(undefined)],
    ['Infinity', estimate(Infinity)],
    ['NaN', estimate(Number.NaN)],
    ['one bad item among good ones', estimate(100, -5, 200)],
    ['no items', estimate()],
    ['a nameless item', { items: [{ calories: 10 }] }],
    ['a blank name', { items: [{ name: '  ', calories: 10 }] }],
    ['far too many items', estimate(...Array(31).fill(10))],
    ['items that are not a list', { items: 'roti', total: 80 }],
    ['no items key', { total: 80 }],
    ['a list', [{ name: 'roti', calories: 80 }]],
    ['text', 'roti 80'],
    ['nothing', null],
  ])('rejects %s', (_name, raw) => {
    expect(validateMealEstimate(raw)).toBeNull();
  });

  it('accepts the limits themselves', () => {
    expect(validateMealEstimate(estimate(3000, 2000))?.total).toBe(5000);
    expect(validateMealEstimate(estimate(1))?.total).toBe(1);
  });

  it('shortens a very long item name', () => {
    const result = validateMealEstimate({ items: [{ name: 'x'.repeat(500), calories: 10 }] });
    expect(result?.items[0].name).toHaveLength(80);
  });
});

describe('cleanDescription', () => {
  it('trims, drops NUL and cuts to what the database takes', () => {
    expect(cleanDescription('  2 roti\n ')).toBe('2 roti');
    expect(cleanDescription('a\u0000b')).toBe('ab');
    expect(cleanDescription(' \n\t ')).toBe('');
    expect([...cleanDescription('🍛'.repeat(1200))]).toHaveLength(1000);
  });
});

describe('parseCalories', () => {
  it.each([
    ['1', 1],
    [' 450 ', 450],
    ['1,200', 1200],
    ['5000', 5000],
  ])('reads "%s"', (text, expected) => {
    expect(parseCalories(text)).toBe(expected);
  });

  it.each(['', '0', '-5', '12.5', 'abc', '5001', '1e3'])('refuses "%s"', (text) => {
    expect(parseCalories(text)).toBeNull();
  });
});

describe('sumToday', () => {
  const rows = [
    { logged_at: '2026-12-11T19:00:00Z', ml: 250 }, // 00:30 IST on the 12th
    { logged_at: '2026-12-11T18:00:00Z', ml: 1000 }, // 23:30 IST on the 11th
    { logged_at: '2026-12-12T18:30:00+00:00', ml: 500 }, // 00:00 IST on the 13th
    { logged_at: '2026-12-12T18:29:59.999+00:00', ml: 100 }, // still the 12th
  ];

  it('adds up one IST day, not one UTC day', () => {
    expect(sumToday(rows, (r) => r.ml, '2026-12-12')).toBe(350);
    expect(sumToday(rows, (r) => r.ml, '2026-12-11')).toBe(1000);
  });

  it('is 0 for no rows', () => {
    expect(sumToday([], () => 1, '2026-12-12')).toBe(0);
  });
});

describe('percent', () => {
  it('is the share of the goal reached, past 100 too', () => {
    expect(percent(750, 3000)).toBe(25);
    expect(percent(0, 3000)).toBe(0);
    expect(percent(4500, 3000)).toBe(150);
  });

  it('is 0 rather than broken for a goal of 0', () => {
    expect(percent(100, 0)).toBe(0);
  });
});

describe('newestFirst and istTime', () => {
  it('orders by instant, whatever the offset in the text', () => {
    const rows = [
      { logged_at: '2026-12-12T10:00:00+05:30' },
      { logged_at: '2026-12-12T06:00:00Z' },
    ];
    expect(newestFirst(rows)).toEqual([rows[1], rows[0]]);
  });

  it('shows the time in India', () => {
    expect(istTime('2026-12-11T19:00:00Z')).toBe('12:30 AM');
    expect(istTime('2026-12-12T11:35:00+00:00')).toBe('5:05 PM');
  });
});

describe('database', () => {
  const folder = resolve(__dirname, '../../supabase/migrations');
  const sql = readdirSync(folder)
    .sort()
    .map((file) => readFileSync(join(folder, file), 'utf8'))
    .join('\n');

  // Undo and delete are soft, so both tables need the column.
  it.each(['water_logs', 'meal_logs'])('has a migration that adds deleted_at to %s', (table) => {
    expect(sql).toMatch(
      new RegExp(`alter table public\\.${table}\\s+add column deleted_at timestamptz;`),
    );
  });
});

describe('typed amounts', () => {
  it.each([
    ['330', 330],
    [' 1,500 ', 1500],
    ['5000', 5000],
  ])('takes %s ml of water', (text, ml) => {
    expect(parseWaterMl(text)).toBe(ml);
  });

  it.each(['', '  ', '0', '-1', '2.5', 'abc', '5001'])('refuses "%s" ml', (text) => {
    expect(parseWaterMl(text)).toBeNull();
  });

  it('takes a goal from 1 to 20000', () => {
    expect([parseGoal('1'), parseGoal('20,000')]).toEqual([1, 20000]);
    expect([parseGoal(''), parseGoal('0'), parseGoal('20001'), parseGoal('2e3')]).toEqual([
      null,
      null,
      null,
      null,
    ]);
  });
});

it('reads the India clock time of an instant', () => {
  expect(istClock('2026-11-30T18:35:00.000Z')).toBe('00:05');
});
