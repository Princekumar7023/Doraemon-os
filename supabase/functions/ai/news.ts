// The `news_digest` task: headlines from free public RSS feeds, five picked and put in one line each.
//
// No key and no paid search. Feed text is untrusted: the model only gives an item's number and a
// line; the link, title and source name always come from the feed that was fetched, so a news item
// can never be invented, and a feed cannot add a link of its own choosing to what is shown.

import { z } from 'npm:zod@4';

import type { ChatMessage } from '../_shared/groq.ts';
import { buildMessages } from './prompts.ts';

export const CATEGORIES = ['india', 'tech', 'business', 'world'] as const;
export type Category = (typeof CATEGORIES)[number];

export type Feed = { source: string; url: string; category?: Category };

/** Well-known, stable feeds: Indian national, technology and business, and one for the world. */
export const NEWS_FEEDS: Feed[] = [
  { source: 'The Hindu', category: 'india', url: 'https://www.thehindu.com/news/national/feeder/default.rss' },
  { source: 'Hindustan Times', category: 'india', url: 'https://www.hindustantimes.com/feeds/rss/india-news/rssfeed.xml' },
  { source: 'The Hindu', category: 'tech', url: 'https://www.thehindu.com/sci-tech/technology/feeder/default.rss' },
  { source: 'Mint', category: 'tech', url: 'https://www.livemint.com/rss/technology' },
  { source: 'The Hindu', category: 'business', url: 'https://www.thehindu.com/business/feeder/default.rss' },
  { source: 'Economic Times', category: 'business', url: 'https://economictimes.indiatimes.com/rssfeedstopstories.cms' },
  { source: 'BBC', category: 'world', url: 'https://feeds.bbci.co.uk/news/world/rss.xml' },
];

export const FEED_TIMEOUT_MS = 5000;
/** Bytes read from one feed at most; the rest is ignored. */
export const FEED_MAX_BYTES = 512 * 1024;
const PER_FEED = 12;
const MAX_CANDIDATES = 40;
export const DIGEST_SIZE = 5;
/** Headlines kept for each category's own list. */
export const PER_CATEGORY = 8;
const URL_MAX = 2000;

/** Only what the feed itself gave: a picture and a time are left out when there is none. */
type Extras = { category?: Category; image?: string; published?: string };
export type FeedItem = { title: string; description: string; link: string; source: string } & Extras;
export type NewsItem = { line: string; source: string; link: string; title: string } & Extras;
export type Headline = { title: string; source: string; link: string } & Extras;

export type NewsDeps = {
  /** The feed's text, or a rejection when it is down, slow or too big. */
  fetchText(url: string): Promise<string>;
  groq(messages: ChatMessage[], temperature?: number): Promise<unknown>;
};

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

function decode(text: string): string {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => safeChar(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => safeChar(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (whole, name) => ENTITIES[name.toLowerCase()] ?? whole)
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function safeChar(code: number): string {
  return Number.isInteger(code) && code > 31 && code < 0x110000 ? String.fromCodePoint(code) : ' ';
}

function tag(block: string, name: string): string {
  const m = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i').exec(block);
  return m ? decode(m[1]) : '';
}

function httpLink(value: string): string | null {
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null;
  } catch {
    return null;
  }
}

const cut = (text: string, max: number) => [...text].slice(0, max).join('').trim();

const attribute = (element: string, name: string) =>
  new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(element)?.slice(1).find((v) => v !== undefined) ?? '';

/** A picture from media:content, media:thumbnail or an image enclosure: https only, or nothing. */
export function imageOf(block: string): string | undefined {
  const elements = block.match(/<(media:content|media:thumbnail|enclosure)\b[^>]*>/gi) ?? [];
  for (const element of elements) {
    const type = attribute(element, 'type').toLowerCase();
    const medium = attribute(element, 'medium').toLowerCase();
    // An enclosure may be audio or video: it counts only when it says it is a picture.
    if (/^<enclosure/i.test(element) && !type.startsWith('image/')) continue;
    if ((type && !type.startsWith('image/')) || (medium && medium !== 'image')) continue;
    try {
      const url = new URL(decode(attribute(element, 'url')));
      if (url.protocol === 'https:' && url.toString().length <= URL_MAX) return url.toString();
    } catch {
      // Not an address: try the next.
    }
  }
  return undefined;
}

function publishedOf(block: string): string | undefined {
  const at = Date.parse(tag(block, 'pubDate') || tag(block, 'published') || tag(block, 'updated'));
  return Number.isNaN(at) ? undefined : new Date(at).toISOString();
}

/** Items of an RSS or Atom feed. Broken XML gives what can be read, never an error. */
export function parseRss(xml: string, source: string): FeedItem[] {
  const items: FeedItem[] = [];
  const blocks = xml.match(/<(item|entry)[\s>][\s\S]*?<\/\1>/gi) ?? [];
  for (const block of blocks) {
    const title = cut(tag(block, 'title'), 200);
    const atomHref = /<link[^>]*href="([^"]+)"/i.exec(block)?.[1] ?? '';
    const link = httpLink(tag(block, 'link') || decode(atomHref));
    const description = cut(tag(block, 'description') || tag(block, 'summary'), 200);
    const image = imageOf(block);
    const published = publishedOf(block);
    if (title && link) {
      items.push({ title, description, link, source, ...(image && { image }), ...(published && { published }) });
    }
    if (items.length === PER_FEED) break;
  }
  return items;
}

const key = (title: string) => title.toLowerCase().replace(/[^a-z0-9ऀ-ॿ]+/g, ' ').trim();

/** Every feed at once; one that fails is skipped. Repeated links and headlines are dropped. */
export async function fetchFeeds(deps: NewsDeps, feeds = NEWS_FEEDS, max = MAX_CANDIDATES): Promise<FeedItem[]> {
  const settled = await Promise.allSettled(feeds.map((feed) => deps.fetchText(feed.url)));
  const links = new Set<string>();
  const titles = new Set<string>();
  const all: FeedItem[][] = feeds.map(() => []);
  settled.forEach((result, index) => {
    if (result.status !== 'fulfilled') return;
    const { source, category } = feeds[index];
    const own: FeedItem[] = [];
    for (const item of parseRss(result.value, source)) {
      const title = key(item.title);
      if (links.has(item.link) || titles.has(title)) continue;
      links.add(item.link);
      titles.add(title);
      own.push({ ...item, ...(category && { category }) });
    }
    all[index] = own;
  });
  // Take from each feed in turn, so one long feed cannot fill the list.
  const mixed: FeedItem[] = [];
  for (let round = 0; mixed.length < max && all.some((list) => list.length > round); round++) {
    for (const list of all) if (list?.[round]) mixed.push(list[round]);
  }
  return mixed.slice(0, max);
}

const extrasOf = ({ category, image, published }: Extras): Extras => ({
  ...(category && { category }),
  ...(image && { image }),
  ...(published && { published }),
});

/** Each category's own headlines, as the feeds wrote them: no AI, so nothing can be invented. */
export function headlinesOf(items: FeedItem[]): Headline[] {
  return CATEGORIES.flatMap((category) =>
    items
      .filter((item) => item.category === category)
      .slice(0, PER_CATEGORY)
      .map((item) => ({ title: item.title, source: item.source, link: item.link, ...extrasOf(item) })),
  );
}

const Pick = z.object({ n: z.number().int(), line: z.string() });
const NewsOut = z.object({ line: z.string().min(1).max(220), source: z.string().min(1), link: z.string().url(), title: z.string() });

/** The model's picks, matched to fetched items by number; an unknown or repeated number is dropped. */
export function digestOf(raw: unknown, items: FeedItem[]): NewsItem[] {
  const list = (raw as { items?: unknown } | null)?.items;
  if (!Array.isArray(list)) throw new Error('no items');
  const fetched = new Set(items.map((item) => item.link));
  const used = new Set<number>();
  const out: NewsItem[] = [];
  for (const entry of list) {
    const pick = Pick.safeParse(entry);
    if (!pick.success) continue;
    const item = items[pick.data.n - 1];
    if (!item || used.has(pick.data.n) || !fetched.has(item.link)) continue;
    const line = cut(pick.data.line.replace(/\s+/g, ' '), 220);
    const checked = NewsOut.safeParse({ line, source: item.source, link: item.link, title: item.title });
    if (!checked.success) continue;
    used.add(pick.data.n);
    out.push({ ...checked.data, ...extrasOf(item) });
    if (out.length === DIGEST_SIZE) break;
  }
  if (out.length === 0) throw new Error('no usable items');
  return out;
}

export class NewsUnavailable extends Error {
  override name = 'NewsUnavailable';
}

/** The day's digest. Throws NewsUnavailable when no feed could be read. */
export async function runNewsDigest(input: unknown, deps: NewsDeps): Promise<{ items: NewsItem[]; feed: Headline[] }> {
  const { today, interests } = (input ?? {}) as Record<string, unknown>;
  const everything = await fetchFeeds(deps, NEWS_FEEDS, Infinity);
  const items = everything.slice(0, MAX_CANDIDATES);
  if (items.length === 0) throw new NewsUnavailable('no feeds');
  const messages = buildMessages('news_digest', {
    today: typeof today === 'string' ? today.slice(0, 10) : '',
    interests: Array.isArray(interests)
      ? interests.filter((value) => typeof value === 'string').slice(0, 10).map((value) => cut(value, 40))
      : [],
    items: items.map((item, index) => ({
      n: index + 1,
      title: item.title,
      description: item.description,
      source: item.source,
      category: item.category,
    })),
  });
  return { items: digestOf(await deps.groq(messages), items), feed: headlinesOf(everything) };
}
