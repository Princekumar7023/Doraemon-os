/** The day's news as the function sends it, checked again on the phone before it is shown. */
import { z } from 'zod';

export type NewsItem = { line: string; source: string; link: string; title: string };
export type NewsDigest = { items: NewsItem[] };

const Item = z.object({
  line: z.string().trim().min(1).max(220),
  source: z.string().trim().min(1).max(60),
  link: z.string().url().refine((url) => /^https?:\/\//i.test(url)),
  title: z.string().trim().max(200).catch(''),
});

/** Null for anything that is not one to five good items; a bad item alone is dropped. */
export function validateNews(raw: unknown): NewsDigest | null {
  const list = (raw as { items?: unknown } | null)?.items;
  if (!Array.isArray(list)) return null;
  const items = list.flatMap((entry) => {
    const parsed = Item.safeParse(entry);
    return parsed.success ? [parsed.data] : [];
  });
  return items.length > 0 ? { items: items.slice(0, 5) } : null;
}
