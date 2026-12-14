// The `ai` Edge Function, free of I/O so it can be tested with stubs (index.ts wires the real deps).
// Order: method -> JWT -> body -> quota -> Groq. Response bodies are fixed codes only: no error
// details, keys, tokens or prompts ever reach the client or the logs.

import type { ChatMessage } from '../_shared/groq.ts';
import { repeatsTitle } from './learning.ts';
import { NewsUnavailable, runNewsDigest, type NewsDeps } from './news.ts';
import { buildMessages, isAiTask, temperatureFor } from './prompts.ts';
import { cardsOf, itemsOf } from './suggest.ts';
import { buildTips, withLevers } from './tips.ts';
import { questionOf, runWebSearch, type WebDeps } from './web.ts';

export const MAX_INPUT_CHARS = 20_000;
/** Raw body cap, checked before parsing; generous for JSON escaping of a 20 000-char input. */
const MAX_BODY_CHARS = 100_000;

export type Deps = WebDeps & NewsDeps & {
  /** Verifies the JWT with Supabase Auth; null when it is not a valid, current session. */
  getUserId(jwt: string): Promise<string | null>;
  /** consume_ai_quota() as the user: true when a call was counted, false when the cap is reached. */
  consumeQuota(jwt: string): Promise<boolean>;
};

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
const fail = (status: number, error: string) => reply(status, { error });

function bearer(req: Request): string | null {
  const m = /^Bearer\s+(\S+)$/i.exec(req.headers.get('authorization') ?? '');
  return m ? m[1] : null;
}

function inputSize(input: unknown): number {
  return typeof input === 'string' ? input.length : (JSON.stringify(input) ?? '').length;
}

async function readBody(req: Request): Promise<{ task: unknown; input: unknown } | null> {
  const declared = Number(req.headers.get('content-length') ?? '0');
  if (declared > MAX_BODY_CHARS * 4) return null;
  let text: string;
  try {
    text = await req.text();
  } catch {
    return null;
  }
  if (text.length > MAX_BODY_CHARS) return null;
  try {
    const body = JSON.parse(text);
    if (!body || typeof body !== 'object' || Array.isArray(body) || !('input' in body)) return null;
    return { task: body.task, input: body.input };
  } catch {
    return null;
  }
}

export async function handle(req: Request, deps: Deps): Promise<Response> {
  if (req.method !== 'POST') return fail(405, 'method_not_allowed');

  const jwt = bearer(req);
  if (!jwt) return fail(401, 'unauthorized');
  let userId: string | null;
  try {
    userId = await deps.getUserId(jwt);
  } catch {
    userId = null;
  }
  if (!userId) return fail(401, 'unauthorized');

  const body = await readBody(req);
  if (!body || !isAiTask(body.task) || inputSize(body.input) > MAX_INPUT_CHARS) {
    return fail(400, 'bad_request');
  }
  const asked = body.task === 'web_search' ? questionOf(body.input) : null;
  if (body.task === 'web_search' && !asked) return fail(400, 'bad_request');
  const suggestion = body.task === 'suggest' ? itemsOf(body.input) : null;
  if (body.task === 'suggest' && !suggestion) return fail(400, 'bad_request');
  const tips = body.task === 'saving_tips';
  const messages = buildMessages(
    body.task,
    suggestion ?? (tips ? withLevers(body.input) : body.input),
  );

  let allowed: boolean;
  try {
    allowed = await deps.consumeQuota(jwt);
  } catch {
    console.error('ai: quota check failed');
    return fail(503, 'ai_unavailable');
  }
  if (!allowed) return fail(429, 'quota_exceeded');

  try {
    if (asked) return reply(200, { data: await runWebSearch(asked, jwt, deps) });
    if (body.task === 'news_digest') return reply(200, { data: await runNewsDigest(body.input, deps) });

    let data = await deps.groq(messages, temperatureFor(body.task));
    if (body.task === 'learning_card' && repeatsTitle(data, body.input)) {
      data = await deps.groq(messages, temperatureFor(body.task));
      if (repeatsTitle(data, body.input)) throw new Error('repeated title');
    }
    // An answer that is not a list of tips or cards fails here, and so is refunded like any other.
    if (suggestion) return reply(200, { data: { cards: cardsOf(data, suggestion.items) } });
    return reply(200, { data: tips ? buildTips(data, body.input) : data });
  } catch (err) {
    // Log the error class only: messages could in theory echo upstream text.
    console.error(`ai: provider failed (${err instanceof Error ? err.name : 'unknown'})`);
    try {
      await deps.refundQuota(jwt);
    } catch {
      console.error('ai: quota refund failed');
    }
    return fail(503, err instanceof NewsUnavailable ? 'news_unavailable' : 'ai_unavailable');
  }
}
