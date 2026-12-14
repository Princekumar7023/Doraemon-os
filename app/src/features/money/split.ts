/** One entry divided into parts, each with its own category. All sums are in paise. */
import { CATEGORIES } from '@/lib/categories';

import { parseAmount, type Kind } from './validators';

export const MIN_PARTS = 2;
export const MAX_PARTS = 5;

export type Split = { category: string; amount: number };
/** A part while it is being edited: the amount is whatever has been typed. */
export type PartDraft = { category: string; amount: string };

type Whole = { category: string; amount: number; splits?: Split[] | null };

/** What category totals are made of: the parts of a split entry, else the entry itself. */
export function partsOf(row: Whole): Split[] {
  return row.splits?.length ? row.splits : [{ category: row.category, amount: Number(row.amount) }];
}

const paise = (rupees: number) => Math.round(rupees * 100);

export const startParts = (category: string): PartDraft[] => [
  { category, amount: '' },
  { category: 'Other', amount: '' },
];

/** What is still to be shared out, in rupees; below nothing when the parts are too much. */
export function remaining(total: number, parts: PartDraft[]): number {
  const given = parts.reduce((sum, part) => sum + paise(parseAmount(part.amount) ?? 0), 0);
  return (paise(total) - given) / 100;
}

/** The parts as they would be saved; null unless there are 2 to 5 good ones adding up exactly. */
export function toSplits(total: number, kind: Kind, parts: PartDraft[]): Split[] | null {
  if (parts.length < MIN_PARTS || parts.length > MAX_PARTS) return null;
  const allowed: readonly string[] = CATEGORIES[kind];
  const splits: Split[] = [];
  for (const part of parts) {
    const amount = parseAmount(part.amount);
    if (amount === null || !allowed.includes(part.category)) return null;
    splits.push({ category: part.category, amount });
  }
  return remaining(total, parts) === 0 ? splits : null;
}

/** The biggest part's category, the first of equals: what the entry itself is filed under. */
export const mainCategory = (splits: Split[]): string =>
  splits.reduce((best, part) => (part.amount > best.amount ? part : best)).category;

/** Reads the stored column; anything that is not a list of parts counts as no split. */
export function readSplits(raw: unknown): Split[] | null {
  if (!Array.isArray(raw) || raw.length < MIN_PARTS || raw.length > MAX_PARTS) return null;
  const splits: Split[] = [];
  for (const item of raw) {
    const { category, amount } = (item ?? {}) as Record<string, unknown>;
    if (typeof category !== 'string' || typeof amount !== 'number' || !(amount > 0)) return null;
    splits.push({ category, amount });
  }
  return splits;
}
