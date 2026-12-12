/**
 * Task 8e: which source a cooked dish takes its value from, and whether that value can be believed.
 * The reasons are in docs/design/food-table-sources.md. No network.
 */
import { findFood, kcalFor } from '@/features/health/foods';
import { FOODS } from '@/features/health/foodTable';
import { checkItems, parseMeal, toDraftItems } from '@/features/health/meal';

const draft = (...items: Record<string, unknown>[]) => toDraftItems(parseMeal({ items })!);

describe('rows that moved to an Indian source', () => {
  it.each([
    ['paratha', 298.3, 'INDB ASC097'],
    ['naan', 286.4, 'INDB ASC142'],
    ['chawal', 117.2, 'INDB ASC113'],
    ['veg pulao', 113, 'INDB ASC115'],
    ['veg biryani', 174.6, 'INDB ASC123'],
    ['mutton biryani', 190.8, 'INDB ASC122'],
    ['dal', 111.2, 'INDB OSR144'],
    ['sambar', 96.9, 'INDB ASC167'],
    ['egg bhurji', 156, 'INDB ASC059'],
    ['fried egg', 223.7, 'INDB ASC057'],
    ['chicken curry', 129.2, 'INDB ASC240'],
    ['fish curry', 111.1, 'INDB ASC246'],
    ['idli', 137.5, 'INDB ASC144'],
    ['masala dosa', 164.6, 'INDB ASC146'],
    ['upma', 147.9, 'INDB BFP039'],
    ['egg sandwich', 286, 'INDB ASC024'],
    ['barfi', 408.3, 'INDB ASC335'],
    ['hot chocolate', 90, 'INDB BFP011'],
    ['nimbu pani', 20.8, 'INDB ASC008'],
    ['hot and sour soup', 31.5, 'INDB ASC092'],
    ['dal makhani', 103.1, 'INDB ASC160'],
    ['pav bhaji', 96.5, 'INDB OSR112'],
  ])('%s is %s kcal per 100 g, from %s', (name, kcal, source) => {
    expect(findFood(name)).toMatchObject({ kcal, source });
  });

  // INDB counts all the oil in the frying pan, or floods the recipe, for these.
  it.each([
    ['roti', 'USDA'],
    ['puri', 'USDA'],
    ['samosa', 'USDA'],
    ['fish fry', 'USDA'],
    ['medu vada', 'USDA'],
    ['dosa', 'USDA'],
    ['chai', 'USDA'],
    ['palak paneer', 'USDA'],
    ['kheer', 'USDA'],
    ['khichdi', 'USDA'],
  ])('%s stays on %s', (name, source) => {
    expect(findFood(name)!.source.startsWith(source)).toBe(true);
  });
});

describe('foods with no value that can be believed', () => {
  it.each(['chicken biryani', 'gulab jamun', 'jalebi', 'pakora', 'vada pav', 'kadhi'])(
    'leaves %s to the AI, labelled an estimate',
    (name) => {
      expect(findFood(name)).toBeNull();
      const [item] = draft({ name, qty: 1, unit: 'plate', grams: 250, calories: 400 });
      expect(item).toMatchObject({ source: 'ai', calories: '400', foodId: null });
    },
  );
});

describe('the reviewed values', () => {
  it('give the same calories for the same input, whatever the AI guesses', () => {
    const meal = (guess: number) =>
      checkItems(
        draft(
          { name: 'upma', qty: 1, unit: 'bowl', calories: guess },
          { name: 'dal makhani', qty: 1, unit: 'katori', calories: guess },
          { name: 'pav bhaji', qty: 1, unit: 'plate', calories: guess },
        ),
      )?.total;
    const expected = [
      ['upma', 170],
      ['dal makhani', 150],
      ['pav bhaji', 581],
    ].reduce((sum, [name, grams]) => sum + kcalFor(findFood(name as string)!, grams as number), 0);
    expect(meal(1)).toBe(expected);
    expect(meal(2000)).toBe(expected);
  });
});

/**
 * kcal per 100 g that each kind of cooked food can believably have. A value below the floor usually
 * means a watery or lean recipe; one above the ceiling, frying oil counted as eaten.
 */
const COOKED: Record<string, { range: [number, number]; ids: string }> = {
  'breads': {
    range: [140, 420],
    ids: 'roti paratha aloo-paratha paneer-paratha methi-paratha gobhi-paratha mooli-paratha puri naan thepla makki-roti',
  },
  'rice dishes': {
    range: [105, 200],
    ids: 'rice brown-rice jeera-rice pulao matar-pulao veg-biryani mutton-biryani fried-rice chicken-fried-rice lemon-rice khichdi curd-chawal',
  },
  'dal and pulse curries': {
    range: [100, 185],
    ids: 'dal dal-makhani rajma chole kala-chana lobia soybean-curry',
  },
  'thin dals': { range: [20, 100], ids: 'sambar rasam' },
  'vegetable sabzi': {
    range: [60, 230],
    ids: 'mix-veg aloo-sabzi aloo-gobhi aloo-matar jeera-aloo aloo-methi aloo-shimla bhindi baingan-bharta cabbage-peas sarson-saag mushroom-matar karela',
  },
  'paneer dishes': {
    range: [100, 200],
    ids: 'matar-paneer palak-paneer shahi-paneer paneer-butter-masala kadai-paneer paneer-sabzi',
  },
  'egg, meat and fish': {
    range: [100, 280],
    ids: 'boiled-egg omelette egg-bhurji fried-egg egg-curry chicken-curry butter-chicken chicken-korma chilli-chicken tandoori-chicken chicken-breast fried-chicken fish-curry fish-fry prawn-curry fried-prawn mutton-curry mutton-korma keema seekh-kebab',
  },
  'breakfast dishes': {
    range: [120, 280],
    ids: 'idli dosa masala-dosa vada upma semiya-upma poha besan-chilla moong-chilla dhokla sabudana-khichdi',
  },
  'porridge': { range: [80, 130], ids: 'oats cornflakes-milk daliya' },
  'sandwiches and snacks': {
    range: [90, 360],
    ids: 'veg-sandwich grilled-sandwich egg-sandwich chicken-sandwich samosa french-fries pizza veg-burger cheese-burger chicken-burger momos spring-roll chowmein chicken-chowmein pasta nachos pav-bhaji',
  },
  'halwa and kheer': { range: [100, 250], ids: 'suji-halwa gajar-halwa kheer' },
  'ladoo and barfi': { range: [350, 500], ids: 'ladoo besan-ladoo barfi kaju-katli' },
  'bakery': { range: [220, 500], ids: 'cake chocolate-cake pastry cookie doughnut' },
  'chutney and pickle': { range: [70, 280], ids: 'coconut-chutney green-chutney pickle' },
  'soups': { range: [15, 60], ids: 'veg-soup tomato-soup hot-sour-soup sweet-corn-soup chicken-soup' },
  'made drinks': {
    range: [15, 110],
    ids: 'chaas chai coffee cold-coffee hot-chocolate nimbu-pani mango-shake banana-shake thandai aam-panna jaljeera',
  },
  'raita': { range: [50, 100], ids: 'raita' },
};

/** USDA rows that are not a cooked dish: ingredients, plain boiled food and things bought ready. */
const NOT_A_DISH = new Set(
  'bread toast brown-bread pav croissant boiled-chana boiled-moong sprouts curd cheese-slice butter ghee oil cream condensed-milk cornflakes papad potato-chips popcorn peanuts ice-cream chocolate sugar honey peanut-butter mayonnaise ketchup rusk black-tea green-tea black-coffee orange-juice apple-juice cola lemon-soda energy-drink beer soy-milk boiled-potato sweet-potato boiled-corn'.split(
    ' ',
  ),
);

const COOKED_ROWS = Object.entries(COOKED).flatMap(([kind, { range, ids }]) =>
  ids.split(' ').map((id) => [id, kind, ...range] as const),
);

describe('plausible values', () => {
  // So a new row cannot slip in unchecked.
  it('sorts every food into exactly one cooked kind, or says it is not a dish', () => {
    const cooked = COOKED_ROWS.map(([id]) => id);
    for (const { id, source } of FOODS) {
      const times = cooked.filter((other) => other === id).length;
      // IFCT and Open Food Facts rows are raw or packaged unless listed above. No INDB row is.
      const raw =
        times === 0 && (NOT_A_DISH.has(id) || /^(IFCT|Open Food Facts) /.test(source));
      expect([id, times + (raw ? 1 : 0)]).toEqual([id, 1]);
    }
    const known = new Set(FOODS.map((f) => f.id));
    expect([...cooked, ...NOT_A_DISH].filter((id) => !known.has(id))).toEqual([]);
  });

  it.each(COOKED_ROWS)('%s is believable for %s (%d to %d)', (id, _kind, min, max) => {
    const { kcal } = FOODS.find((f) => f.id === id)!;
    expect(kcal).toBeGreaterThanOrEqual(min);
    expect(kcal).toBeLessThanOrEqual(max);
  });
});
