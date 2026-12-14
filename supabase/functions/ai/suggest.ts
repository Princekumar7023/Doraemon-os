// The `suggest` task: from a short list of mails, a shared text or events, cards for what needs doing.
//
// Everything in the items is untrusted text written by someone else. The model only proposes; this
// file keeps a card only when it points at an item that was sent, keeps one card per item, keeps
// only the card's own fields (so nothing in a mail can become an action), and sets each fact's
// source from the item itself, never from the model.

import { z } from 'npm:zod@4';

export const MAX_ITEMS = 10;
export const SNIPPET_MAX = 300;
/** A shared text may be longer than a mail's snippet. */
export const SHARE_MAX = 4000;

const SOURCES = ['mail', 'share', 'calendar'] as const;
export type SourceKind = (typeof SOURCES)[number];

export type SuggestItem = {
  ref: string;
  source: SourceKind;
  subject: string;
  sender: string;
  snippet: string;
  received: string;
};

export type Card = {
  ref: string;
  title: string;
  why: string;
  steps: string[];
  facts: { text: string; source: string }[];
  starts_on?: string;
  ends_on?: string;
};

const clean = (value: unknown, max: number) =>
  typeof value === 'string'
    ? [...value.replaceAll('\u0000', '').replace(/\s+/g, ' ').trim()].slice(0, max).join('').trim()
    : '';

/** The items as they may reach the model: known fields only, each cut to size; null if none. */
export function itemsOf(input: unknown): { today: string; items: SuggestItem[] } | null {
  const { items, today } = (input ?? {}) as Record<string, unknown>;
  if (!Array.isArray(items)) return null;
  const kept: SuggestItem[] = [];
  const seen = new Set<string>();
  for (const raw of items.slice(0, MAX_ITEMS)) {
    const item = (raw ?? {}) as Record<string, unknown>;
    const ref = clean(item.ref, 200);
    const source = SOURCES.find((kind) => kind === item.source);
    if (!ref || !source || seen.has(ref)) continue;
    seen.add(ref);
    kept.push({
      ref,
      source,
      subject: clean(item.subject, 200),
      sender: clean(item.sender, 100),
      snippet: clean(item.snippet, source === 'share' ? SHARE_MAX : SNIPPET_MAX),
      received: clean(item.received, 40),
    });
  }
  if (kept.length === 0) return null;
  return { today: typeof today === 'string' ? today.slice(0, 10) : '', items: kept };
}

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const line = (max: number) => z.string().transform((value) => clean(value, max));

const CardShape = z.object({
  ref: z.string(),
  title: line(120).pipe(z.string().min(1)),
  why: line(200).catch(''),
  steps: z.array(line(120)).catch([]),
  facts: z.array(z.object({ text: line(160) }).transform(({ text }) => text)).catch([]),
  starts_on: day.optional().catch(undefined),
  ends_on: day.optional().catch(undefined),
});

/** Where a fact came from, as the card shows it: from the item, never from the model. */
export function sourceLabel(item: SuggestItem): string {
  if (item.source === 'share') return 'Share kiya hua text';
  if (item.source === 'calendar') return 'Calendar';
  return item.sender ? `Mail: ${item.sender}` : 'Mail';
}

/** The model's answer made safe: cards for sent items only, one each; [] means nothing to do. */
export function cardsOf(raw: unknown, items: SuggestItem[]): Card[] {
  const list = (raw as { cards?: unknown } | null)?.cards;
  if (!Array.isArray(list)) throw new Error('no cards');
  const byRef = new Map(items.map((item) => [item.ref, item]));
  const cards: Card[] = [];
  for (const entry of list) {
    const parsed = CardShape.safeParse(entry);
    if (!parsed.success) continue;
    const item = byRef.get(parsed.data.ref);
    if (!item) continue;
    byRef.delete(item.ref);
    const { ref, title, why, starts_on, ends_on } = parsed.data;
    const range = starts_on && ends_on && ends_on < starts_on ? {} : { starts_on, ends_on: starts_on ? ends_on : undefined };
    cards.push({
      ref,
      title,
      why,
      steps: parsed.data.steps.filter(Boolean).slice(0, 3),
      facts: parsed.data.facts.filter(Boolean).slice(0, 3).map((text) => ({ text, source: sourceLabel(item) })),
      ...(range.starts_on ? { starts_on: range.starts_on } : {}),
      ...(range.ends_on ? { ends_on: range.ends_on } : {}),
    });
  }
  return cards;
}
