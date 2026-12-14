/** The day's news as the function sends it, checked again on the phone before it is shown. */
import { z } from 'zod';

export const CATEGORIES = ['india', 'tech', 'business', 'world'] as const;
export type Category = (typeof CATEGORIES)[number];

/** One story as any card draws it, and as a bookmark keeps it. */
export type Story = {
  headline: string;
  source: string;
  link: string;
  category?: Category;
  /** An https picture from the feed. */
  image?: string;
  /** ISO time the feed gave. */
  published?: string;
};

export type NewsItem = Omit<Story, 'headline'> & { line: string; title: string };
export type NewsDigest = {
  /** The five picked, each in one line. */
  items: NewsItem[];
  /** Each category's headlines; empty in a digest kept from before there were categories. */
  feed: Story[];
};

const URL_MAX = 2000;
const link = z.string().url().max(URL_MAX).refine((url) => /^https?:\/\//i.test(url));
// A bad extra is dropped on its own; it must not cost the story.
const extras = {
  category: z.enum(CATEGORIES).optional().catch(undefined),
  image: z.string().url().max(URL_MAX).refine((url) => /^https:\/\//i.test(url)).optional().catch(undefined),
  published: z.string().max(40).refine((at) => !Number.isNaN(Date.parse(at))).optional().catch(undefined),
};
const source = z.string().trim().min(1).max(60);

const Item = z.object({
  line: z.string().trim().min(1).max(220),
  source,
  link,
  title: z.string().trim().max(200).catch(''),
  ...extras,
});
const Headline = z
  .object({ title: z.string().trim().min(1).max(200), source, link, ...extras })
  .transform(({ title, ...rest }) => ({ headline: title, ...rest }));
export const SavedStory = z.object({ headline: z.string().trim().min(1).max(220), source, link, ...extras });

/** Leaves out the extras that were not there, so that nothing is kept as `undefined`. */
export const tidy = <T extends object>(value: T): T =>
  Object.fromEntries(Object.entries(value).filter(([, one]) => one !== undefined)) as T;

function each<T extends object>(list: unknown, schema: z.ZodType<T>, most: number): T[] {
  if (!Array.isArray(list)) return [];
  return list
    .flatMap((entry) => {
      const parsed = schema.safeParse(entry);
      return parsed.success ? [tidy(parsed.data)] : [];
    })
    .slice(0, most);
}

/** Null for anything without one good item; a bad item alone is dropped. */
export function validateNews(raw: unknown): NewsDigest | null {
  const value = raw as { items?: unknown; feed?: unknown } | null;
  const items = each(value?.items, Item, 5);
  return items.length > 0 ? { items, feed: each(value?.feed, Headline, 40) } : null;
}

export const storyOf = ({ line, title: _title, ...rest }: NewsItem): Story => ({ headline: line, ...rest });
