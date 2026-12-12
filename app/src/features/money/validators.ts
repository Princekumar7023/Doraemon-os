import { z } from 'zod';

import { CATEGORIES } from '@/lib/categories';

export type Kind = 'expense' | 'income';

export type ParsedEntry = {
  kind: Kind;
  amount: number;
  category: string;
  note: string;
  /** YYYY-MM-DD in India, never after today. */
  date: string;
};

export const MAX_AMOUNT = 10_000_000;
export const MAX_ENTRIES = 20;
export const NOTE_MAX = 200;
const OLDEST_DATE = '2000-01-01';

const toPaise = (n: number) => Math.round(n * 100) / 100;

// Checked again after rounding: the database keeps two decimals and refuses 0.00.
const Amount = z.number().positive().max(MAX_AMOUNT).transform(toPaise).pipe(z.number().positive());

const Entry = z.object({
  kind: z.enum(['expense', 'income']),
  amount: Amount,
  // The model may leave these out altogether, which must not reject the entry.
  category: z.unknown().optional(),
  note: z.unknown().optional(),
  date: z.unknown().optional(),
});

function cleanCategory(kind: Kind, value: unknown): string {
  const wanted = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return CATEGORIES[kind].find((name) => name.toLowerCase() === wanted) ?? 'Other';
}

// Cut by characters, not UTF-16 units: half an emoji (or a NUL) is refused by the database.
function cleanNote(value: unknown): string {
  if (typeof value !== 'string') return '';
  return Array.from(value.replaceAll('\u0000', '').trim()).slice(0, NOTE_MAX).join('');
}

function cleanDate(value: unknown, today: string): string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return today;
  const time = Date.parse(`${value}T00:00:00.000Z`);
  // Rejects dates such as 30 February, which would roll over into March.
  const real = !Number.isNaN(time) && new Date(time).toISOString().startsWith(value);
  return real && value >= OLDEST_DATE && value <= today ? value : today;
}

/**
 * Turns untrusted input (the AI's `entries`, or a form) into entries that are safe to save.
 * Invalid ones are dropped; at most `MAX_ENTRIES` are kept.
 */
export function validateParsedEntries(raw: unknown, today: string): ParsedEntry[] {
  if (!Array.isArray(raw)) return [];
  const entries: ParsedEntry[] = [];
  for (const item of raw) {
    const parsed = Entry.safeParse(item);
    if (!parsed.success) continue;
    const { kind, amount, category, note, date } = parsed.data;
    entries.push({
      kind,
      amount,
      category: cleanCategory(kind, category),
      note: cleanNote(note),
      date: cleanDate(date, today),
    });
    if (entries.length === MAX_ENTRIES) break;
  }
  return entries;
}

/** A typed amount such as "1,200" or "12.50"; null unless it is one the app can save. */
export function parseAmount(text: string): number | null {
  const plain = text.replace(/[,\s]/g, '');
  if (!/^(\d+(\.\d{0,2})?|\.\d{1,2})$/.test(plain)) return null;
  const parsed = Amount.safeParse(Number(plain));
  return parsed.success ? parsed.data : null;
}
