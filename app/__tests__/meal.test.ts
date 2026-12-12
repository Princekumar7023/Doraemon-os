import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { findFood, kcalFor, portionOf } from '@/features/health/foods';
import { FOODS } from '@/features/health/foodTable';
import {
  checkItems,
  isEstimate,
  newItem,
  parseMeal,
  pickSize,
  portionText,
  renameItem,
  savedItems,
  setCalories,
  setGrams,
  sizeChoices,
  toDraftItems,
} from '@/features/health/meal';

const food = (name: string) => {
  const found = findFood(name);
  if (!found) throw new Error(`not in the table: ${name}`);
  return found;
};

/** The items as the app drafts them from what the model sent. */
const draft = (...items: Record<string, unknown>[]) => toDraftItems(parseMeal({ items })!);
const total = (items: ReturnType<typeof draft>) => checkItems(items)?.total;

const ROTI = { name: 'roti', qty: 2, unit: 'piece', calories: 999 };
const DAL = { name: 'dal', qty: 1, unit: 'katori', calories: 999 };
const RICE = { name: 'chawal', qty: 1, unit: 'plate', calories: 999 };
const UNKNOWN = { name: 'zunka bhakar special', qty: 1, unit: 'plate', grams: 200, calories: 300 };

describe('the food table', () => {
  it('has at least 150 foods, each with a unique id, a value and a named source', () => {
    expect(FOODS.length).toBeGreaterThanOrEqual(150);
    expect(new Set(FOODS.map((f) => f.id)).size).toBe(FOODS.length);
    for (const f of FOODS) {
      expect([f.id, f.source]).toEqual([
        f.id,
        expect.stringMatching(/^(IFCT 2017|USDA FNDDS|USDA SR|INDB|Open Food Facts) \S+$/),
      ]);
      expect([f.id, f.kcal >= 0 && f.kcal <= 900]).toEqual([f.id, true]);
    }
  });

  it('gives every food usable household measures, small to large', () => {
    for (const f of FOODS) {
      const units = Object.keys(f.portions);
      expect([f.id, units.length > 0]).toEqual([f.id, true]);
      for (const unit of units) {
        const [small, medium, large] = portionOf(f, unit).grams;
        expect([f.id, unit, small > 0 && small <= medium && medium <= large]).toEqual([
          f.id,
          unit,
          true,
        ]);
      }
    }
  });

  // One name must never mean two foods, or the same input could give different calories.
  it('never lists the same name under two foods', () => {
    for (const f of FOODS) {
      for (const name of [f.name, ...f.aliases]) expect([name, food(name).id]).toEqual([name, f.id]);
    }
  });

  it.each([
    'roti', 'chapati', 'paratha', 'rice', 'chawal', 'dal', 'rajma', 'chole', 'sambar', 'sabzi',
    'paneer', 'egg', 'chicken curry', 'fish curry', 'idli', 'dosa', 'poha', 'upma', 'chai', 'milk',
    'dahi', 'banana', 'apple', 'mango', 'ladoo', 'biscuit', 'maggi', 'samosa', 'pizza', 'burger',
  ])('knows %s', (name) => {
    expect(findFood(name)).not.toBeNull();
  });

  it('matches plurals, capitals and filler words, but not a different dish', () => {
    expect(food('Rotis').id).toBe(food('roti').id);
    expect(food('  Chapatis ').id).toBe(food('roti').id);
    expect(food('plain dosa').id).toBe(food('dosa').id);
    expect(food('rice (chawal)').id).toBe(food('rice').id);
    expect(findFood('roti pizza roll')).toBeNull();
    expect(findFood('dal chawal thali')).toBeNull();
    expect(findFood('')).toBeNull();
    expect(findFood('constructor')).toBeNull();
  });

  it('is computed as grams x kcal per 100 g', () => {
    expect(kcalFor(food('roti'), 80)).toBe(Math.round((80 * food('roti').kcal) / 100));
    expect(kcalFor({ ...food('roti'), kcal: 250 }, 40)).toBe(100);
  });
});

describe('a parsed meal', () => {
  it('takes table foods from the table, whatever the AI says', () => {
    const items = draft(ROTI, DAL, RICE);
    expect(items.map((i) => [i.source, i.grams])).toEqual([
      ['table', '80'],
      ['table', '150'],
      ['table', '250'],
    ]);
    const expected = [
      kcalFor(food('roti'), 80),
      kcalFor(food('dal'), 150),
      kcalFor(food('rice'), 250),
    ];
    expect(items.map((i) => Number(i.calories))).toEqual(expected);
    expect(total(items)).toBe(expected.reduce((a, b) => a + b));
  });

  it('gives the same calories for the same input, every time', () => {
    const once = total(draft(ROTI, DAL, RICE));
    expect(total(draft(ROTI, DAL, RICE))).toBe(once);
    // A different guess from the AI changes nothing.
    expect(total(draft({ ...ROTI, calories: 1 }, { ...DAL, calories: 2000 }, RICE))).toBe(once);
    // Nor does leaving the guess out.
    expect(
      total(draft({ name: 'roti', qty: 2, unit: 'piece' }, { name: 'dal', qty: 1, unit: 'katori' }, RICE)),
    ).toBe(once);
  });

  it('uses the AI estimate only for what the table does not have, and says so', () => {
    const [item] = draft(UNKNOWN);
    expect(item).toMatchObject({ source: 'ai', calories: '300', grams: '200', foodId: null });
    expect(isEstimate([item])).toBe(true);
    expect(isEstimate(draft(ROTI))).toBe(false);
  });

  it('keeps an unknown food with no estimate, to be filled in by hand', () => {
    const items = draft(ROTI, { name: 'zunka', qty: 1, unit: 'plate' });
    expect(items).toHaveLength(2);
    expect(items[1]).toMatchObject({ source: 'manual', calories: '' });
    expect(checkItems(items)).toBeNull();
  });

  // The function deployed before this change sends no quantity.
  it('falls back to the estimate when the AI gives no quantity', () => {
    const [item] = draft({ name: 'roti', calories: 200 });
    expect(item).toMatchObject({ source: 'ai', calories: '200', grams: '' });
  });

  it('reads grams, sizes, household words and units a food has no measure for', () => {
    const [grams, small, spoon, kilo, odd] = draft(
      { name: 'paneer', qty: 200, unit: 'g' },
      { name: 'dal', qty: 1, unit: 'katori', size: 'small' },
      { name: 'ghee', qty: 2, unit: 'spoon' },
      { name: 'chawal', qty: 0.5, unit: 'kg' },
      { name: 'samosa', qty: 1, unit: 'plate' },
    );
    expect([grams.grams, small.grams, spoon.grams, kilo.grams, odd.grams]).toEqual([
      '200',
      '100',
      '28',
      '500',
      '200',
    ]);
    expect(portionText(spoon)).toBe('2 tbsp');
    expect(portionText(small)).toBe('1 small katori');
    expect(portionText(grams)).toBe('200 g');
  });

  it.each([
    ['a portion of zero', { name: 'roti', qty: 0, unit: 'piece' }],
    ['a negative portion', { name: 'roti', qty: -2, unit: 'piece' }],
    ['a quantity as text', { name: 'roti', qty: '2', unit: 'piece' }],
    ['an absurd quantity', { name: 'roti', qty: 1e9, unit: 'piece' }],
    ['zero grams', { name: 'zunka', qty: 1, grams: 0, calories: 100 }],
    ['negative grams', { name: 'zunka', qty: 1, grams: -10, calories: 100 }],
    ['negative calories', { name: 'roti', qty: 1, calories: -5 }],
    ['an item over 3000 kcal', { name: 'zunka', qty: 1, calories: 3001 }],
    ['a nameless item', { qty: 1, calories: 10 }],
    ['a blank name', { name: ' ', qty: 1, calories: 10 }],
  ])('rejects the whole answer for %s', (_name, item) => {
    expect(parseMeal({ items: [ROTI, item] })).toBeNull();
  });

  it.each([null, 'roti', [], {}, { items: 'roti' }, { items: [] }, { items: Array(31).fill(ROTI) }])(
    'rejects %j',
    (raw) => {
      expect(parseMeal(raw)).toBeNull();
    },
  );

  it('does not let a meal pass 5000 kcal', () => {
    expect(checkItems(draft({ name: 'roti', qty: 100, unit: 'piece' }))).toBeNull();
    expect(checkItems(draft({ name: 'ghee', qty: 600, unit: 'g' }))).toBeNull();
  });
});

describe('changing a portion', () => {
  it('recalculates from typed grams', () => {
    const [roti] = draft(ROTI);
    const more = setGrams(roti, '120');
    expect(Number(more.calories)).toBe(kcalFor(food('roti'), 120));
    expect(total([more])).toBe(kcalFor(food('roti'), 120));
    expect(portionText(more)).toBe('2 piece, apne grams');
  });

  it.each(['', '0', '-5', 'abc', '1.5', '6000'])('refuses "%s" grams', (grams) => {
    expect(checkItems([setGrams(draft(ROTI)[0], grams)])).toBeNull();
  });

  it('offers small, medium and large, and recalculates when one is picked', () => {
    const [dal] = draft({ name: 'dal', qty: 2, unit: 'katori' });
    const choices = sizeChoices(dal);
    expect(choices.map((c) => [c.size, c.grams])).toEqual([
      ['small', 200],
      ['medium', 300],
      ['large', 400],
    ]);
    const large = pickSize(dal, choices[2]);
    expect(large.grams).toBe('400');
    expect(Number(large.calories)).toBe(kcalFor(food('dal'), 400));
    expect(portionText(large)).toBe('2 large katori');
  });

  it('scales the AI estimate with its grams, and stays labelled an estimate', () => {
    const half = setGrams(draft(UNKNOWN)[0], '100');
    expect(half).toMatchObject({ calories: '150', source: 'ai' });
  });

  it('scales an estimate with no grams by size', () => {
    const [item] = draft({ name: 'zunka', calories: 300 });
    const choices = sizeChoices(item);
    expect(choices.map((c) => c.calories)).toEqual([200, 300, 400]);
    expect(pickSize(item, choices[0])).toMatchObject({ calories: '200', source: 'ai' });
  });

  it('counts calories typed by hand as the user’s own', () => {
    const typed = setCalories(draft(ROTI)[0], '150');
    expect(typed).toMatchObject({ calories: '150', source: 'manual', foodId: null, grams: '' });
    expect(sizeChoices(typed)).toEqual([]);
    expect(renameItem(typed, 'paratha').calories).toBe('150');
  });
});

describe('renaming an item', () => {
  it('looks a table item up again, at its own quantity', () => {
    const paratha = renameItem(draft(ROTI)[0], 'paratha');
    expect(paratha).toMatchObject({ source: 'table', grams: '140' });
    expect(Number(paratha.calories)).toBe(kcalFor(food('paratha'), 140));
  });

  it('asks for calories when a table item becomes something unknown, and recovers', () => {
    const unknown = renameItem(draft(ROTI)[0], 'rot');
    expect(unknown).toMatchObject({ source: 'manual', calories: '', grams: '' });
    expect(renameItem(unknown, 'roti')).toMatchObject({ source: 'table', grams: '80' });
  });

  // Typing "rice kheer" passes through "rice", which is measured in plates.
  it('is not steered by the foods a name passes through while being typed', () => {
    const typed = ['rice', 'rice ', 'rice kheer'].reduce(renameItem, newItem());
    expect(typed).toEqual({ ...renameItem(newItem(), 'rice kheer'), key: typed.key });
    expect(typed).toMatchObject({ unit: 'katori', grams: '150' });

    const [roti] = draft(ROTI);
    const back = ['dal', 'roti'].reduce(renameItem, roti);
    expect(back).toMatchObject({ unit: 'piece', grams: '80' });
  });

  it('fills an added item from the table once it is named', () => {
    const added = renameItem(newItem(), 'lassi');
    expect(added).toMatchObject({ source: 'table', foodId: food('lassi').id });
    expect(Number(added.calories)).toBeGreaterThan(0);
  });
});

describe('what is saved', () => {
  it('keeps each item’s grams and where its calories came from', () => {
    expect(savedItems(draft(ROTI, UNKNOWN))).toEqual([
      {
        name: 'roti',
        food: food('roti').id,
        qty: 2,
        unit: 'piece',
        grams: 80,
        calories: kcalFor(food('roti'), 80),
        source: 'table',
      },
      {
        name: 'zunka bhakar special',
        food: null,
        qty: 1,
        unit: 'plate',
        grams: 200,
        calories: 300,
        source: 'ai',
      },
    ]);
  });

  it('has a migration for the items column, not open to anon', () => {
    const folder = resolve(__dirname, '../../supabase/migrations');
    const sql = readdirSync(folder)
      .sort()
      .map((file) => readFileSync(join(folder, file), 'utf8'))
      .join('\n');
    expect(sql).toMatch(/alter table public\.meal_logs\s+add column items jsonb/);
    expect(sql).toMatch(
      /revoke execute on function public\.clear_stale_meal_items\(\) from public, anon, authenticated;/,
    );
  });
});
