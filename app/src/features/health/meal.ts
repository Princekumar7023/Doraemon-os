/**
 * A meal between "Estimate" and "Confirm". The AI only says what was eaten and how much; calories
 * come from the food table. Its own guess is used for foods the table does not have, and such an
 * item is marked as an estimate.
 */
import { uuid } from 'expo';
import { z } from 'zod';

import {
  findFood,
  foodById,
  kcalFor,
  portionOf,
  readUnit,
  SIZES,
  wholeGrams,
  type Food,
  type FoodUnit,
  type Size,
} from './foods';
import {
  cleanName,
  MAX_ITEM_CALORIES,
  MAX_ITEMS,
  validateMealEstimate,
  type MealEstimate,
} from './validators';

/** The most one item can weigh, and the most of any measure. */
export const MAX_GRAMS = 5000;

/** Where an item's calories came from: the food table, the AI's guess, or typed by hand. */
export type ItemSource = 'table' | 'ai' | 'manual';
export const SOURCE_LABEL: Record<ItemSource, string> = {
  table: 'table se',
  ai: 'andaza (AI)',
  manual: 'khud likha',
};

const amount = z.number().positive().max(MAX_GRAMS).nullish();

/** The most grams of one nutrient an item can have; anything else counts as not known. */
export const MAX_ITEM_MACRO = 500;
export const MACRO_KEYS = ['protein_g', 'carbs_g', 'fat_g', 'fibre_g'] as const;
export type MacroKey = (typeof MACRO_KEYS)[number];
export type MealMacros = Record<MacroKey, number | null>;
export const NO_MACROS: MealMacros = { protein_g: null, carbs_g: null, fat_g: null, fibre_g: null };

// A bad figure is dropped on its own: it must not cost the meal, and is never made up.
const macro = z.number().min(0).max(MAX_ITEM_MACRO).nullish().catch(null);

const Item = z.object({
  name: z.string().transform(cleanName).pipe(z.string().min(1)),
  qty: amount,
  unit: z.string().max(30).nullish(),
  size: z.string().max(30).nullish(),
  // Grams and calories are the AI's guess, used only for a food the table does not have.
  grams: amount,
  calories: z.number().int().min(0).max(MAX_ITEM_CALORIES).nullish(),
  protein_g: macro,
  carbs_g: macro,
  fat_g: macro,
  fibre_g: macro,
});
const Meal = z.object({ items: z.array(Item).min(1).max(MAX_ITEMS) });

export type ParsedItem = z.infer<typeof Item>;

/**
 * The AI's untrusted parse, or null. One bad item rejects the whole answer, since leaving it out
 * would undercount. Any total the model sends is ignored.
 */
export function parseMeal(raw: unknown): ParsedItem[] | null {
  const parsed = Meal.safeParse(raw);
  return parsed.success ? parsed.data.items : null;
}

export type DraftItem = {
  key: string;
  name: string;
  /** How much was said; null when the AI did not say, so the table cannot be used. */
  qty: number | null;
  /** The measure that was said, if any. */
  said: FoodUnit | null;
  /** The measure used: `said`, unless the food cannot be counted in it. */
  unit: FoodUnit | null;
  size: Size;
  /** The table food the calories come from. */
  foodId: string | null;
  /** As typed; '' when unknown. */
  grams: string;
  calories: string;
  source: ItemSource;
  /** Calories typed by hand: renaming the item must not replace them. */
  typed: boolean;
  /** The AI's guess, kept for a food that is not in the table. */
  ai: { name: string; calories: number; grams: number | null } | null;
  /** The AI's estimate of the nutrients, and what amount of which food it was for. */
  macros?: (MealMacros & { name: string; grams: number | null; calories: number | null }) | null;
};

const BLANK = { foodId: null, grams: '', calories: '', source: 'manual' } as const;

/** An item added by hand: one of whatever it turns out to be. */
export function newItem(): DraftItem {
  return {
    key: uuid.v4(),
    name: '',
    qty: 1,
    said: null,
    unit: null,
    size: 'medium',
    typed: false,
    ai: null,
    ...BLANK,
  };
}

/** `item` as `qty` of a table food. */
function fromTable(item: DraftItem, food: Food, qty: number): DraftItem {
  // From what was said, not from whatever food the name matched before.
  const { unit, grams } = portionOf(food, item.said);
  const weight = wholeGrams(qty * grams[SIZES.indexOf(item.size)]);
  return {
    ...item,
    unit,
    foodId: food.id,
    grams: String(weight),
    calories: String(kcalFor(food, weight)),
    source: 'table',
  };
}

/** `item` as the AI guessed it. */
function fromAi(item: DraftItem, ai: NonNullable<DraftItem['ai']>): DraftItem {
  return {
    ...item,
    foodId: null,
    grams: ai.grams === null ? '' : String(Math.round(ai.grams)),
    calories: String(ai.calories),
    source: 'ai',
  };
}

function toDraftItem(parsed: ParsedItem): DraftItem {
  const read = parsed.unit ? readUnit(parsed.unit) : null;
  const size = SIZES.find((s) => s === parsed.size?.toLowerCase()) ?? 'medium';
  const item: DraftItem = {
    ...newItem(),
    name: parsed.name,
    qty: parsed.qty == null ? null : parsed.qty * (read?.times ?? 1),
    said: read?.unit ?? null,
    unit: read?.unit ?? null,
    size,
    ai:
      parsed.calories == null
        ? null
        : { name: parsed.name, calories: parsed.calories, grams: parsed.grams ?? null },
    macros: MACRO_KEYS.some((key) => parsed[key] != null)
      ? {
          name: parsed.name,
          grams: parsed.grams ?? null,
          calories: parsed.calories ?? null,
          protein_g: parsed.protein_g ?? null,
          carbs_g: parsed.carbs_g ?? null,
          fat_g: parsed.fat_g ?? null,
          fibre_g: parsed.fibre_g ?? null,
        }
      : null,
  };
  const food = findFood(item.name);
  if (food && item.qty !== null) return fromTable(item, food, item.qty);
  return item.ai ? fromAi(item, item.ai) : item;
}

export const toDraftItems = (items: ParsedItem[]): DraftItem[] => items.map(toDraftItem);

/** A typed weight from 1 to MAX_GRAMS, or null. */
export function parseGrams(text: string): number | null {
  if (!/^\s*\d+\s*$/.test(text)) return null;
  const grams = Number(text);
  return grams >= 1 && grams <= MAX_GRAMS ? grams : null;
}

/** Whether the item's calories follow its grams. */
export const hasGrams = (item: DraftItem) =>
  item.source === 'table' || (item.source === 'ai' && item.ai?.grams != null);

/** A new weight, with the calories worked out again. A bad one leaves no calories. */
export function setGrams(item: DraftItem, text: string): DraftItem {
  const grams = parseGrams(text);
  const food = item.source === 'table' && item.foodId ? foodById(item.foodId) : null;
  let calories = '';
  if (grams !== null) {
    if (food) calories = String(kcalFor(food, grams));
    else if (item.ai?.grams) calories = String(Math.round((item.ai.calories * grams) / item.ai.grams));
  }
  return { ...item, grams: text, calories };
}

export type SizeChoice = { size: Size; grams: number | null; calories: number };

const SCALE: Record<Size, number> = { small: 2 / 3, medium: 1, large: 4 / 3 };

/** Small, medium and large for this item; none for calories typed by hand. */
export function sizeChoices(item: DraftItem): SizeChoice[] {
  const food = item.source === 'table' && item.foodId ? foodById(item.foodId) : null;
  if (food) {
    // Said in grams: offer the food's usual measure instead.
    const inGrams = item.unit === 'g' || item.unit === 'ml';
    const portion = portionOf(food, inGrams ? null : item.unit);
    const count = inGrams ? 1 : (item.qty ?? 1);
    return SIZES.map((size, i) => {
      const grams = wholeGrams(count * portion.grams[i]);
      return { size, grams, calories: kcalFor(food, grams) };
    });
  }
  if (item.source !== 'ai' || !item.ai) return [];
  const ai = item.ai;
  return SIZES.map((size) => ({
    size,
    grams: ai.grams === null ? null : Math.round(ai.grams * SCALE[size]),
    calories: Math.round(ai.calories * SCALE[size]),
  }));
}

export const isChosen = (item: DraftItem, choice: SizeChoice) =>
  choice.grams === null
    ? item.calories === String(choice.calories)
    : item.grams === String(choice.grams);

export function pickSize(item: DraftItem, choice: SizeChoice): DraftItem {
  const next = { ...item, size: choice.size };
  return choice.grams === null
    ? { ...next, calories: String(choice.calories) }
    : setGrams(next, String(choice.grams));
}

/** Calories typed over whatever was there. */
export function setCalories(item: DraftItem, text: string): DraftItem {
  return { ...item, calories: text, source: 'manual', foodId: null, grams: '', typed: true };
}

/** A corrected name: looked up again, unless the calories were typed by hand. */
export function renameItem(item: DraftItem, name: string): DraftItem {
  const next = { ...item, name };
  if (item.typed) return next;
  const food = findFood(name);
  if (food && item.qty !== null) return fromTable(next, food, item.qty);
  // The guess was for the AI's own name; a table food's guess says nothing about another dish.
  const ai = item.ai;
  if (ai && (ai.name === name || !findFood(ai.name))) return fromAi(next, ai);
  return { ...next, ...BLANK };
}

/** The assumed portion in words, such as "2 piece" or "1 small katori". */
export function portionText(item: DraftItem): string {
  if (item.unit === 'g' || item.unit === 'ml') return `${item.qty} ${item.unit}`;
  if (item.qty === null) return 'portion pata nahi';
  const unit = item.unit ?? '';
  const chosen = sizeChoices(item).find((choice) => isChosen(item, choice));
  if (hasGrams(item) && !chosen) return `${item.qty} ${unit}, apne grams`.replace('  ', ' ');
  const size = chosen && chosen.size !== 'medium' ? `${chosen.size} ` : '';
  return `${item.qty} ${size}${unit}`.trim();
}

const tenth = (value: number) => Math.round(value * 10) / 10;

/**
 * An item's nutrients for the amount now shown: the AI's estimate, scaled by weight (else by
 * calories). Not known once the calories are typed by hand or the food is another one.
 */
export function itemMacros(item: DraftItem): MealMacros {
  const basis = item.macros;
  if (!basis || item.source === 'manual' || item.name !== basis.name) return NO_MACROS;
  const grams = parseGrams(item.grams);
  const calories = Number(item.calories);
  const factor =
    grams !== null && basis.grams
      ? grams / basis.grams
      : basis.calories && calories > 0
        ? calories / basis.calories
        : null;
  if (factor === null) return NO_MACROS;
  return Object.fromEntries(
    MACRO_KEYS.map((key) => {
      const value = basis[key];
      return [key, value === null ? null : tenth(value * factor)];
    }),
  ) as MealMacros;
}

/** The meal's nutrients. One item without a figure leaves it unknown: a part sum would undercount. */
export function mealMacros(items: DraftItem[]): MealMacros {
  const each = items.map(itemMacros);
  return Object.fromEntries(
    MACRO_KEYS.map((key) => [
      key,
      each.length > 0 && each.every((one) => one[key] !== null)
        ? tenth(each.reduce((sum, one) => sum + (one[key] ?? 0), 0))
        : null,
    ]),
  ) as MealMacros;
}

/** Only the figures that are known, for saving. */
export const knownMacros = (macros: MealMacros): Partial<MealMacros> =>
  Object.fromEntries(MACRO_KEYS.filter((key) => macros[key] !== null).map((key) => [key, macros[key]]));

/** Grams typed by hand: '' is not known (null); anything that is not 0 to 500 is wrong (undefined). */
export function parseMacro(text: string): number | null | undefined {
  const plain = text.trim();
  if (plain === '') return null;
  if (!/^\d+(\.\d)?$/.test(plain)) return undefined;
  const value = Number(plain);
  return value <= MAX_ITEM_MACRO ? value : undefined;
}

/** The items as they would be saved, checked like the AI's own; null if they cannot be. */
export function checkItems(items: DraftItem[]): MealEstimate | null {
  return validateMealEstimate({
    items: items.map(({ name, calories }) => ({
      name,
      calories: /^\s*\d+\s*$/.test(calories) ? Number(calories) : NaN,
    })),
  });
}

/** Whether any of the total is the AI's guess. */
export const isEstimate = (items: DraftItem[]) => items.some((item) => item.source === 'ai');

export type SavedItem = {
  name: string;
  food: string | null;
  qty: number | null;
  unit: FoodUnit | null;
  grams: number | null;
  calories: number;
  source: ItemSource;
} & Partial<MealMacros>;

/** What is stored with the meal. Only for items that have passed checkItems. */
export function savedItems(items: DraftItem[]): SavedItem[] {
  return items.map((item) => ({
    name: cleanName(item.name),
    food: item.foodId,
    qty: item.qty,
    unit: item.unit,
    grams: parseGrams(item.grams),
    calories: Number(item.calories),
    source: item.source,
    ...knownMacros(itemMacros(item)),
  }));
}
