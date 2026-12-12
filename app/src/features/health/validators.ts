import { z } from 'zod';

export type MealItem = { name: string; calories: number };
export type MealEstimate = { items: MealItem[]; total: number };

export const MAX_ITEM_CALORIES = 3000;
export const MAX_MEAL_CALORIES = 5000;
export const DESCRIPTION_MAX = 1000;
export const MAX_ITEMS = 30;
export const NAME_MAX = 80;

// Cut by characters, not UTF-16 units: half an emoji (or a NUL) is refused by the database.
const clean = (text: string, max: number) =>
  Array.from(text.replaceAll('\u0000', '').trim()).slice(0, max).join('').trim();

/** A meal as typed, ready to save; '' if there is nothing in it. */
export const cleanDescription = (text: string) => clean(text, DESCRIPTION_MAX);
export const cleanName = (name: string) => clean(name, NAME_MAX);

const Item = z.object({
  name: z.string().transform(cleanName).pipe(z.string().min(1)),
  calories: z.number().int().min(0).max(MAX_ITEM_CALORIES),
});

const Estimate = z.object({ items: z.array(Item).min(1).max(MAX_ITEMS) });

/**
 * Turns the AI's untrusted estimate into one that is safe to save, or null. One bad item rejects
 * the whole answer, since leaving it out would undercount. The total is added up here; the
 * model's own total is ignored.
 */
export function validateMealEstimate(raw: unknown): MealEstimate | null {
  const parsed = Estimate.safeParse(raw);
  if (!parsed.success) return null;
  const { items } = parsed.data;
  const total = items.reduce((sum, item) => sum + item.calories, 0);
  return total >= 1 && total <= MAX_MEAL_CALORIES ? { items, total } : null;
}
