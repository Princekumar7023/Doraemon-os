/**
 * Live questions. The model only says that one is live; the app decides whether to search, and what
 * is sent is the current message alone. What comes back is an answer with links: it has no actions,
 * and the model is never shown it again.
 */

export const QUERY_MAX = 200;
const ANSWER_MAX = 1500;
const MAX_SOURCES = 3;

export type Source = { name: string; url: string };
export type WebAnswer = {
  status: 'ok' | 'capped' | 'failed';
  answer: string;
  sources: Source[];
  /** Why the request itself failed, in words for the screen. */
  problem?: string;
};

// A question about the user's own things is never sent to a search, whatever the model says.
const OWN = /\b(mera|meri|mere|mujhe|maine|apna|apni|apne|my)\b/i;
const THINGS =
  /\b(kharch\w*|paisa|paise|budget|tasks?|kaam|notes?|paani|pani|water|calories?|meals?|reminders?|goals?|savings?)\b/i;
const ASKS_OWN =
  /\b(kitna|kitne|kitni)\s+(kharch\w*|tasks?|kaam|paani|pani|calories?)\s+(hua|hue|hui|baaki|bache|piya|li|liya|kiya)\b/i;

export function mayGoToWeb(message: string): boolean {
  return !(OWN.test(message) && THINGS.test(message)) && !ASKS_OWN.test(message);
}

/** The whole input of the `web_search` task: nothing but this message and the day. */
export function webInput(message: string, today: string) {
  return { question: [...message.trim()].slice(0, QUERY_MAX).join(''), today };
}

const isSource = (value: unknown): value is Source => {
  const { name, url } = (value ?? {}) as Partial<Source>;
  return typeof name === 'string' && name !== '' && typeof url === 'string' && /^https?:\/\//i.test(url);
};

/** The validator handed to `callAi`: throws (a bad response) on anything else. */
export function parseWebAnswer(raw: unknown): WebAnswer {
  const { status, answer, sources } = (raw ?? {}) as Record<string, unknown>;
  if (status === 'failed') return { status, answer: '', sources: [] };
  const words = typeof answer === 'string' ? answer.trim().slice(0, ANSWER_MAX) : '';
  if ((status !== 'ok' && status !== 'capped') || !words) throw new Error('not a web answer');
  const links = (Array.isArray(sources) ? sources : [])
    .filter(isSource)
    .slice(0, MAX_SOURCES)
    .map(({ name, url }) => ({ name, url }));
  // "Web se" is only said of an answer that can show where it came from.
  if (status === 'ok' && links.length === 0) throw new Error('no source');
  return { status, answer: words, sources: status === 'ok' ? links : [] };
}
