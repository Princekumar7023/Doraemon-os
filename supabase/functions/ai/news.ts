// The `news_digest` task: headlines from free public RSS feeds, five picked and put in one line each.
//
// No key and no paid search. Feed text is untrusted: the model only gives an item's number and a
// line; the link, title and source name always come from the feed that was fetched, so a news item
// can never be invented, and a feed cannot add a link of its own choosing to what is shown.

import { z } from 'npm:zod@4';

import type { ChatMessage } from '../_shared/groq.ts';
import { buildMessages } from './prompts.ts';

export type Feed = { source: string; url: string };

/** Well-known, stable feeds: Indian national, technology and business. */
export const NEWS_FEEDS: Feed[] = [
  { source: 'The Hindu', url: 'https://www.thehindu.com/news/national/feeder/default.rss' },
  { source: 'Hindustan Times', url: 'https://www.hindustantimes.com/feeds/rss/india-news/rssfeed.xml' },
  { source: 'The Hindu', url: 'https://www.thehindu.com/sci-tech/technology/feeder/default.rss' },
  { source: 'Mint', url: 'https://www.livemint.com/rss/technology' },
  { source: 'The Hindu', url: 'https://www.thehindu.com/business/feeder/default.rss' },
  { source: 'Economic Times', url: 'https://economictimes.indiatimes.com/rssfeedstopstories.cms' },
];

export const FEED_TIMEOUT_MS = 5000;
/** Bytes read from one feed at most; the rest is ignored. */
export const FEED_MAX_BYTES = 512 * 1024;
const PER_FEED = 12;
const MAX_CANDIDATES = 40;
export const DIGEST_SIZE = 5;

export type FeedItem = { title: string; description: string; link: string; source: string };
export type NewsItem = { line: string; source: string; link: string; title: string };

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

/** Items of an RSS or Atom feed. Broken XML gives what can be read, never an error. */
export function parseRss(xml: string, source: string): FeedItem[] {
  const items: FeedItem[] = [];
  const blocks = xml.match(/<(item|entry)[\s>][\s\S]*?<\/\1>/gi) ?? [];
  for (const block of blocks) {
    const title = cut(tag(block, 'title'), 200);
    const atomHref = /<link[^>]*href="([^"]+)"/i.exec(block)?.[1] ?? '';
    const link = httpLink(tag(block, 'link') || decode(atomHref));
    const description = cut(tag(block, 'description') || tag(block, 'summary'), 200);
    if (title && link) items.push({ title, description, link, source });
    if (items.length === PER_FEED) break;
  }
  return items;
}

const key = (title: string) => title.toLowerCase().replace(/[^a-z0-9ऀ-ॿ]+/g, ' ').trim();

/** Every feed at once; one that fails is skipped. Repeated links and headlines are dropped. */
export async function fetchFeeds(deps: NewsDeps, feeds = NEWS_FEEDS): Promise<FeedItem[]> {
  const settled = await Promise.allSettled(feeds.map((feed) => deps.fetchText(feed.url)));
  const links = new Set<string>();
  const titles = new Set<string>();
  const all: FeedItem[] = [];
  settled.forEach((result, index) => {
    if (result.status !== 'fulfilled') return;
    for (const item of parseRss(result.value, feeds[index].source)) {
      const title = key(item.title);
      if (links.has(item.link) || titles.has(title)) continue;
      links.add(item.link);
      titles.add(title);
      all.push(item);
    }
  });
  // Take from each feed in turn, so one long feed cannot fill the list.
  const bySource = feeds.map((_, index) => all.filter((item) => item.source === feeds[index].source));
  const mixed: FeedItem[] = [];
  for (let round = 0; mixed.length < MAX_CANDIDATES && bySource.some((list) => list.length > round); round++) {
    for (const list of bySource) if (list[round] && !mixed.includes(list[round])) mixed.push(list[round]);
  }
  return mixed.slice(0, MAX_CANDIDATES);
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
    out.push(checked.data);
    if (out.length === DIGEST_SIZE) break;
  }
  if (out.length === 0) throw new Error('no usable items');
  return out;
}

export class NewsUnavailable extends Error {
  override name = 'NewsUnavailable';
}

/** The day's digest. Throws NewsUnavailable when no feed could be read. */
export async function runNewsDigest(input: unknown, deps: NewsDeps): Promise<{ items: NewsItem[] }> {
  const { today, interests } = (input ?? {}) as Record<string, unknown>;
  const items = await fetchFeeds(deps);
  if (items.length === 0) throw new NewsUnavailable('no feeds');
  const messages = buildMessages('news_digest', {
    today: typeof today === 'string' ? today.slice(0, 10) : '',
    interests: Array.isArray(interests)
      ? interests.filter((value) => typeof value === 'string').slice(0, 10).map((value) => cut(value, 40))
      : [],
    items: items.map((item, index) => ({ n: index + 1, title: item.title, description: item.description, source: item.source })),
  });
  return { items: digestOf(await deps.groq(messages), items) };
}
