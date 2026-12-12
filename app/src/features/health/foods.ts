/**
 * Looking a food up in the table and working out its calories. All of it is plain arithmetic, so
 * the same food and the same grams always give the same number.
 */
import { FOODS } from './foodTable';

export type FoodUnit =
  | 'piece'
  | 'katori'
  | 'bowl'
  | 'plate'
  | 'cup'
  | 'glass'
  | 'slice'
  | 'tbsp'
  | 'tsp'
  | 'packet'
  | 'g'
  | 'ml';
export type Size = 'small' | 'medium' | 'large';
export const SIZES: readonly Size[] = ['small', 'medium', 'large'];

/** Grams of one measure: the medium one, or all three sizes. */
export type Portion = number | readonly [small: number, medium: number, large: number];

export type Food = {
  id: string;
  name: string;
  /** Per 100 g. */
  kcal: number;
  /** The dataset and record the value was taken from. */
  source: string;
  /** The first one is what "1" means when no measure is said. */
  portions: Partial<Record<FoodUnit, Portion>>;
  aliases: readonly string[];
};

/** For a measure the food has none of its own for. Countable ones have no sensible default. */
const GENERIC: Partial<Record<FoodUnit, number>> = {
  katori: 150,
  bowl: 250,
  plate: 250,
  cup: 150,
  glass: 200,
  tbsp: 15,
  tsp: 5,
};

/** Words that do not change which dish is meant. */
const FILLER = new Set([
  'plain', 'cooked', 'homemade', 'home', 'fresh', 'ka', 'ki', 'ke', 'wala', 'wali', 'of', 'the', 'a',
]);

const normalise = (name: string) =>
  name
    .toLowerCase()
    // Letters, numbers and combining marks (Hindi vowel signs) only.
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, ' ')
    .trim();

const singular = (words: string[], cut: number) =>
  words.map((w) => (w.length > 3 && w.endsWith('s') ? w.slice(0, -cut) : w));

/** The spellings to try for a name, the closest first. */
function variants(name: string): string[] {
  const words = normalise(name).split(' ').filter(Boolean);
  const bare = words.filter((w) => !FILLER.has(w));
  return [words, bare, singular(bare, 1), singular(bare, 2)].map((w) => w.join(' '));
}

const INDEX = new Map<string, Food>();
for (const food of FOODS) {
  for (const name of [food.name, ...food.aliases]) INDEX.set(normalise(name), food);
}
const BY_ID = new Map(FOODS.map((food) => [food.id, food]));

export const foodById = (id: string) => BY_ID.get(id) ?? null;

/**
 * The table's food of this name, or null. Only whole names match: "chicken biryani" is never
 * taken for "chicken".
 */
export function findFood(name: string): Food | null {
  // "rice (chawal)" is tried whole, then without the brackets, then as what is in them.
  const inBrackets = /\(([^)]*)\)/.exec(name)?.[1] ?? '';
  for (const spelling of [name, name.replace(/\([^)]*\)/g, ' '), inBrackets]) {
    for (const key of variants(spelling)) {
      const found = key ? INDEX.get(key) : undefined;
      if (found) return found;
    }
  }
  return null;
}

/** Household words, as typed or as the AI might send them. */
const UNIT_WORDS: Record<string, FoodUnit> = {
  piece: 'piece', pieces: 'piece', pc: 'piece', pcs: 'piece', nos: 'piece', number: 'piece',
  katori: 'katori', katoris: 'katori', vati: 'katori',
  bowl: 'bowl', bowls: 'bowl',
  plate: 'plate', plates: 'plate',
  cup: 'cup', cups: 'cup',
  glass: 'glass', glasses: 'glass',
  slice: 'slice', slices: 'slice',
  tbsp: 'tbsp', tablespoon: 'tbsp', tablespoons: 'tbsp', spoon: 'tbsp', spoons: 'tbsp',
  chammach: 'tbsp', chamach: 'tbsp', scoop: 'piece', scoops: 'piece',
  tsp: 'tsp', teaspoon: 'tsp', teaspoons: 'tsp',
  packet: 'packet', packets: 'packet', pack: 'packet', pkt: 'packet',
  g: 'g', gm: 'g', gms: 'g', gram: 'g', grams: 'g',
  ml: 'ml',
};
const THOUSANDS: Record<string, FoodUnit> = { kg: 'g', l: 'ml', litre: 'ml', liter: 'ml' };

/** A unit word as a measure and how many of that measure one of it is; null if unknown. */
export function readUnit(word: string): { unit: FoodUnit; times: number } | null {
  const key = word.trim().toLowerCase();
  if (Object.hasOwn(UNIT_WORDS, key)) return { unit: UNIT_WORDS[key], times: 1 };
  if (Object.hasOwn(THOUSANDS, key)) return { unit: THOUSANDS[key], times: 1000 };
  return null;
}

const threeSizes = (portion: Portion): [number, number, number] =>
  typeof portion === 'number'
    ? [(portion * 2) / 3, portion, (portion * 4) / 3]
    : [...portion];

/**
 * What one of `unit` of this food weighs, in three sizes. A unit the food cannot be measured in
 * becomes its usual one, and the answer says which was used.
 */
export function portionOf(
  food: Food,
  unit: string | null | undefined,
): { unit: FoodUnit; grams: [number, number, number] } {
  // A gram is a gram; millilitres of food and drink weigh about the same.
  if (unit === 'g' || unit === 'ml') return { unit, grams: [1, 1, 1] };
  const own = food.portions[unit as FoodUnit];
  if (own !== undefined) return { unit: unit as FoodUnit, grams: threeSizes(own) };
  const generic = GENERIC[unit as FoodUnit];
  if (generic !== undefined) return { unit: unit as FoodUnit, grams: threeSizes(generic) };
  const [usual, portion] = Object.entries(food.portions)[0];
  return { unit: usual as FoodUnit, grams: threeSizes(portion!) };
}

/** A weight in whole grams, never nothing: one pistachio is under a gram. */
export const wholeGrams = (grams: number) => Math.max(1, Math.round(grams));

export const kcalFor = (food: Food, grams: number) => Math.round((grams * food.kcal) / 100);
