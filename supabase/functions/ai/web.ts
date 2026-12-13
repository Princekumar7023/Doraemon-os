// The `web_search` task: one search for the user's current message, answered from the results.
//
// Privacy: only `question` is read from the input, so notes, tasks, money and chat history cannot
// reach the search. Safety: the reply is an answer and links, nothing else; web text can never
// become an action, and source names and links are the search's, never the model's.

import type { ChatMessage } from '../_shared/groq.ts';
import type { SearchResult } from '../_shared/tavily.ts';
import { buildMessages, offlineMessages } from './prompts.ts';

export const QUERY_MAX = 200;
const ANSWER_MAX = 1500;
const MAX_SOURCES = 3;

export type Source = { name: string; url: string };
export type WebReply = { status: 'ok' | 'capped' | 'failed'; answer: string; sources: Source[] };

export type WebDeps = {
  /** consume_search_quota() as the user: false when this month's searches are used up. */
  consumeSearch(jwt: string): Promise<boolean>;
  refundSearch(jwt: string): Promise<void>;
  search(query: string): Promise<SearchResult[]>;
  groq(messages: ChatMessage[], temperature?: number): Promise<unknown>;
  refundQuota(jwt: string): Promise<void>;
};

export type Question = { question: string; today: string };

/** The current message, cut to QUERY_MAX characters; null when there is none. */
export function questionOf(input: unknown): Question | null {
  const { question, today } = (input ?? {}) as Record<string, unknown>;
  if (typeof question !== 'string') return null;
  const cut = [...question.trim()].slice(0, QUERY_MAX).join('').trim();
  if (!cut) return null;
  return { question: cut, today: typeof today === 'string' ? today.slice(0, 10) : '' };
}

export function sourcesOf(results: SearchResult[]): Source[] {
  const found = new Map<string, string>();
  for (const { url } of results) {
    const name = new URL(url).hostname.replace(/^www\./, '');
    if (!found.has(name)) found.set(name, url);
  }
  return [...found].slice(0, MAX_SOURCES).map(([name, url]) => ({ name, url }));
}

function answerOf(raw: unknown): string {
  const answer = (raw as { answer?: unknown } | null)?.answer;
  if (typeof answer !== 'string' || !answer.trim()) throw new Error('no answer');
  return answer.trim().slice(0, ANSWER_MAX);
}

/** A count given back is worth a try, never worth losing the reply over. */
async function giveBack(refund: () => Promise<void>): Promise<void> {
  try {
    await refund();
  } catch {
    console.error('ai: quota refund failed');
  }
}

const FAILED: WebReply = { status: 'failed', answer: '', sources: [] };

/**
 * The daily AI call is already counted. Returns the reply, or throws when there is nothing to send
 * (the caller then refunds that call). A failed search refunds here and says it failed.
 */
export async function runWebSearch(asked: Question, jwt: string, deps: WebDeps): Promise<WebReply> {
  let allowed: boolean;
  try {
    allowed = await deps.consumeSearch(jwt);
  } catch {
    console.error('ai: search quota check failed');
    await giveBack(() => deps.refundQuota(jwt));
    return FAILED;
  }

  if (!allowed) {
    const data = await deps.groq(offlineMessages(asked), 0);
    return { status: 'capped', answer: answerOf(data), sources: [] };
  }

  try {
    const results = await deps.search(asked.question);
    const messages = buildMessages('web_search', {
      ...asked,
      results: results.map(({ title, content }) => ({ title, content })),
    });
    const answer = answerOf(await deps.groq(messages, 0));
    return { status: 'ok', answer, sources: sourcesOf(results) };
  } catch (err) {
    console.error(`ai: web search failed (${err instanceof Error ? err.name : 'unknown'})`);
    await giveBack(() => deps.refundSearch(jwt));
    await giveBack(() => deps.refundQuota(jwt));
    return FAILED;
  }
}
