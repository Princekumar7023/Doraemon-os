/**
 * The AI's cards and the stored rows, checked before use. The AI's answer is untrusted: a card is
 * kept only for an item the app sent, one per item, with the card's own fields cut to size.
 */
import { z } from 'zod';

export const SOURCE_KINDS = ['mail', 'share', 'calendar'] as const;
export type SourceKind = (typeof SOURCE_KINDS)[number];
export type SuggestionStatus = 'new' | 'done' | 'dismissed';

export type Fact = { text: string; source: string };
/** Where a card came from: a label and, for a mail, an event or a shared link, the link. */
export type Resource = { label: string; url?: string };

export type Card = {
  ref: string;
  title: string;
  why: string;
  steps: string[];
  facts: Fact[];
  starts_on: string | null;
  ends_on: string | null;
};

export type Suggestion = Omit<Card, 'ref'> & {
  id: string;
  source_kind: SourceKind;
  source_ref: string;
  noticed_at: string;
  resource: Resource;
  status: SuggestionStatus;
};

const clean = (max: number) =>
  z.string().transform((value) => [...value.replaceAll('\u0000', '').replace(/\s+/g, ' ').trim()].slice(0, max).join('').trim());
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const lines = (max: number) => z.array(clean(max)).catch([]).transform((list) => list.filter(Boolean).slice(0, 3));

const CardShape = z.object({
  ref: z.string(),
  title: clean(120).pipe(z.string().min(1)),
  why: clean(200).catch(''),
  steps: lines(120),
  facts: z
    .array(z.object({ text: clean(160), source: clean(80).catch('') }))
    .catch([])
    .transform((list) => list.filter((fact) => fact.text).slice(0, 3)),
  starts_on: day.nullish().catch(null),
  ends_on: day.nullish().catch(null),
});

/** The `suggest` answer: throws when it is not `{ cards: [...] }`; [] is "nothing to do". */
export function validateCards(raw: unknown, sent: ReadonlySet<string>): Card[] {
  const list = (raw as { cards?: unknown } | null)?.cards;
  if (!Array.isArray(list)) throw new Error('not cards');
  const seen = new Set<string>();
  const cards: Card[] = [];
  for (const entry of list) {
    const parsed = CardShape.safeParse(entry);
    if (!parsed.success || !sent.has(parsed.data.ref) || seen.has(parsed.data.ref)) continue;
    seen.add(parsed.data.ref);
    const { starts_on, ends_on, ...rest } = parsed.data;
    const start = starts_on ?? null;
    const end = start && ends_on && ends_on >= start ? ends_on : null;
    cards.push({ ...rest, starts_on: start, ends_on: end });
  }
  return cards;
}

const Row = z.object({
  id: z.string(),
  source_kind: z.enum(SOURCE_KINDS),
  source_ref: z.string(),
  title: z.string(),
  why: z.string().catch(''),
  noticed_at: z.string(),
  steps: z.array(z.string()).catch([]),
  facts: z.array(z.object({ text: z.string(), source: z.string().catch('') })).catch([]),
  resource: z.object({ label: z.string().catch(''), url: z.string().optional().catch(undefined) }).catch({ label: '' }),
  starts_on: day.nullable().catch(null),
  ends_on: day.nullable().catch(null),
  status: z.enum(['new', 'done', 'dismissed']).catch('new'),
});

/** A stored row as the screens use it; null when it cannot be read. */
export function parseSuggestion(raw: unknown): Suggestion | null {
  const parsed = Row.safeParse(raw);
  if (!parsed.success) return null;
  const url = parsed.data.resource.url;
  return {
    ...parsed.data,
    resource: { label: parsed.data.resource.label, ...(url && /^https?:\/\//.test(url) ? { url } : {}) },
  };
}
