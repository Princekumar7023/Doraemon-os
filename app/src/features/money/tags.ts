/** Free-text tags on entries. Kept in lower case without the "#", so "Trip" and "#trip" are one. */
import type { Transaction } from './logic';
import { totals } from './logic';

export const MAX_TAGS = 5;
export const TAG_MAX = 30;
const SUGGESTIONS = 6;

// A space, a comma or "#" ends a tag (the database allows none of them inside one).
const SEPARATORS = /[\s,#\u0000]+/;

const clean = (word: string) => Array.from(word.toLowerCase()).slice(0, TAG_MAX).join('');

/** The tags already there, then those in the typed words; no repeats, at most five. */
export function addTags(tags: string[], typed: string): string[] {
  const words = typed.split(SEPARATORS).map(clean).filter(Boolean);
  return [...new Set([...tags, ...words])].slice(0, MAX_TAGS);
}

type Tagged = Pick<Transaction, 'tags'>;

/** Every tag used so far, the most used first. */
export function pastTags(rows: Tagged[]): string[] {
  const uses = new Map<string, number>();
  for (const row of rows) {
    for (const tag of row.tags ?? []) uses.set(tag, (uses.get(tag) ?? 0) + 1);
  }
  return [...uses].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([tag]) => tag);
}

/** Past tags not yet on the entry that match what is being typed. */
export function suggestTags(past: string[], chosen: string[], typed: string): string[] {
  const wanted = typed.replace(/[\s,#]+/g, '').toLowerCase();
  return past.filter((tag) => !chosen.includes(tag) && tag.includes(wanted)).slice(0, SUGGESTIONS);
}

export const withTag = <T extends Tagged>(rows: T[], tag: string): T[] =>
  rows.filter((row) => row.tags?.includes(tag));

export function tagTotal(rows: Pick<Transaction, 'tags' | 'kind' | 'amount'>[], tag: string) {
  const tagged = withTag(rows, tag);
  return { count: tagged.length, ...totals(tagged) };
}
