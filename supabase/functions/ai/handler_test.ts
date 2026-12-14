import { assert, assertEquals, assertFalse } from 'jsr:@std/assert@1';

import { AiUnavailable, BadJson, type ChatMessage } from '../_shared/groq.ts';
import { handle, MAX_INPUT_CHARS } from './handler.ts';

const JWT = 'header.payload.sig';
const FAKE_KEY = 'gsk_test_key_must_never_leak';

type Calls = { getUserId: string[]; consume: string[]; refund: string[]; groq: ChatMessage[][] };

function makeDeps(over: Partial<{
  userId: string | null;
  quota: boolean | Error;
  groq: (m: ChatMessage[]) => Promise<unknown>;
}> = {}) {
  const calls: Calls = { getUserId: [], consume: [], refund: [], groq: [] };
  const deps = {
    getUserId: (jwt: string) => {
      calls.getUserId.push(jwt);
      return Promise.resolve(over.userId === undefined ? 'user-1' : over.userId);
    },
    consumeQuota: (jwt: string) => {
      calls.consume.push(jwt);
      const q = over.quota ?? true;
      return q instanceof Error ? Promise.reject(q) : Promise.resolve(q);
    },
    refundQuota: (jwt: string) => {
      calls.refund.push(jwt);
      return Promise.resolve();
    },
    consumeSearch: () => Promise.resolve(true),
    refundSearch: () => Promise.resolve(),
    search: () => Promise.resolve([]),
    fetchText: () => Promise.reject(new Error('offline')),
    groq: (m: ChatMessage[]) => {
      calls.groq.push(m);
      return over.groq ? over.groq(m) : Promise.resolve({ ok: true });
    },
  };
  return { deps, calls };
}

function req(body: unknown, opts: { auth?: string | null; method?: string; raw?: string } = {}) {
  const headers = new Headers({ 'content-type': 'application/json' });
  const auth = opts.auth === undefined ? `Bearer ${JWT}` : opts.auth;
  if (auth !== null) headers.set('authorization', auth);
  const method = opts.method ?? 'POST';
  return new Request('http://localhost/ai', {
    method,
    headers,
    body: method === 'GET' ? undefined : (opts.raw ?? JSON.stringify(body)),
  });
}

const ok = { task: 'parse_expenses', input: { text: 'chai 20', today: '2026-12-12' } };

async function json(res: Response) {
  const text = await res.text();
  return { text, body: JSON.parse(text) };
}

Deno.test('no auth header -> 401 and nothing else runs', async () => {
  const { deps, calls } = makeDeps();
  const res = await handle(req(ok, { auth: null }), deps);
  assertEquals(res.status, 401);
  assertEquals((await json(res)).body, { error: 'unauthorized' });
  assertEquals(calls.consume.length + calls.groq.length, 0);
});

Deno.test('non-bearer auth header -> 401', async () => {
  const { deps } = makeDeps();
  const res = await handle(req(ok, { auth: 'Basic abc' }), deps);
  assertEquals(res.status, 401);
});

Deno.test('JWT the auth server rejects -> 401, no quota used', async () => {
  const { deps, calls } = makeDeps({ userId: null });
  const res = await handle(req(ok), deps);
  assertEquals(res.status, 401);
  assertEquals(calls.getUserId, [JWT]);
  assertEquals(calls.consume.length, 0);
});

Deno.test('unknown task -> 400, no quota used', async () => {
  const { deps, calls } = makeDeps();
  const res = await handle(req({ task: 'nope', input: {} }), deps);
  assertEquals(res.status, 400);
  assertEquals((await json(res)).body, { error: 'bad_request' });
  assertEquals(calls.consume.length, 0);
});

Deno.test('inherited object keys are not tasks', async () => {
  const { deps } = makeDeps();
  for (const task of ['constructor', 'toString', '__proto__']) {
    const res = await handle(req({ task, input: {} }), deps);
    assertEquals(res.status, 400, task);
  }
});

Deno.test('input of 20 001 chars -> 400; 20 000 chars is accepted', async () => {
  assertEquals(MAX_INPUT_CHARS, 20_000);
  const { deps, calls } = makeDeps();
  const tooBig = await handle(req({ task: 'assistant', input: 'x'.repeat(20_001) }), deps);
  assertEquals(tooBig.status, 400);
  assertEquals(calls.consume.length, 0);
  const atLimit = await handle(req({ task: 'assistant', input: 'x'.repeat(20_000) }), deps);
  assertEquals(atLimit.status, 200);
});

Deno.test('object input over the limit when serialised -> 400', async () => {
  const { deps } = makeDeps();
  const res = await handle(req({ task: 'assistant', input: { text: 'x'.repeat(20_000) } }), deps);
  assertEquals(res.status, 400);
});

Deno.test('invalid JSON, missing input, or a huge raw body -> 400', async () => {
  const { deps, calls } = makeDeps();
  assertEquals((await handle(req(null, { raw: '{not json' }), deps)).status, 400);
  assertEquals((await handle(req({ task: 'assistant' }), deps)).status, 400);
  assertEquals((await handle(req(null, { raw: 'x'.repeat(200_000) }), deps)).status, 400);
  assertEquals((await handle(req([1, 2]), deps)).status, 400);
  assertEquals(calls.consume.length, 0);
});

Deno.test('non-POST -> 405', async () => {
  const { deps } = makeDeps();
  assertEquals((await handle(req(null, { method: 'GET' }), deps)).status, 405);
});

Deno.test('quota exhausted -> 429 and groq is never called', async () => {
  const { deps, calls } = makeDeps({ quota: false });
  const res = await handle(req(ok), deps);
  assertEquals(res.status, 429);
  assertEquals((await json(res)).body, { error: 'quota_exceeded' });
  assertEquals(calls.consume, [JWT]);
  assertEquals(calls.groq.length, 0);
  assertEquals(calls.refund.length, 0);
});

Deno.test('quota check failing (database down) -> 503, groq not called, no refund', async () => {
  const { deps, calls } = makeDeps({ quota: new Error('db down') });
  const res = await handle(req(ok), deps);
  assertEquals(res.status, 503);
  assertEquals(calls.groq.length, 0);
  assertEquals(calls.refund.length, 0);
});

Deno.test('success -> 200 with data, quota used once with the caller JWT', async () => {
  const { deps, calls } = makeDeps({ groq: () => Promise.resolve({ entries: [] }) });
  const res = await handle(req(ok), deps);
  assertEquals(res.status, 200);
  assertEquals((await json(res)).body, { data: { entries: [] } });
  assertEquals(calls.consume, [JWT]);
  assertEquals(calls.refund.length, 0);
  assertEquals(calls.groq.length, 1);
  // The server builds the prompt: system prompt first, user input passed as data.
  const [system, user] = calls.groq[0];
  assertEquals(system.role, 'system');
  assertEquals(user.role, 'user');
  assert(user.content.includes('chai 20'));
});

Deno.test('groq failing -> 503 and refundQuota called exactly once', async () => {
  for (const err of [new AiUnavailable(), new BadJson(), new Error('boom')]) {
    const { deps, calls } = makeDeps({ groq: () => Promise.reject(err) });
    const res = await handle(req(ok), deps);
    assertEquals(res.status, 503);
    assertEquals((await json(res)).body, { error: 'ai_unavailable' });
    assertEquals(calls.refund, [JWT]);
  }
});

Deno.test('a failing refund still answers 503', async () => {
  const { deps } = makeDeps({ groq: () => Promise.reject(new AiUnavailable()) });
  const res = await handle(req(ok), { ...deps, refundQuota: () => Promise.reject(new Error('x')) });
  assertEquals(res.status, 503);
});

Deno.test('response bodies never contain the API key, the JWT or error details', async () => {
  const leaky = new Error(`Groq said no for key ${FAKE_KEY}`);
  const scenarios = [
    makeDeps({ groq: () => Promise.reject(leaky) }),
    makeDeps({ quota: new Error(FAKE_KEY) }),
    makeDeps({ quota: false }),
    makeDeps({ userId: null }),
    makeDeps(),
  ];
  for (const { deps } of scenarios) {
    const { text } = await json(await handle(req(ok), deps));
    assertFalse(text.includes(FAKE_KEY), text);
    assertFalse(text.includes(JWT), text);
    assertFalse(text.includes('boom'), text);
  }
});

Deno.test('a meal is read at temperature 0, other tasks at the default', async () => {
  const seen: (number | undefined)[] = [];
  for (const task of ['estimate_meal', 'parse_expenses']) {
    const { deps } = makeDeps();
    const res = await handle(req({ task, input: { text: '2 roti' } }), {
      ...deps,
      groq: (_messages: ChatMessage[], temperature?: number) => {
        seen.push(temperature);
        return Promise.resolve({});
      },
    });
    assertEquals(res.status, 200);
  }
  assertEquals(seen, [0, undefined]);
});
