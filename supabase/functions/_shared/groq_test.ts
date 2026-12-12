import { assert, assertEquals, assertFalse, assertRejects } from 'jsr:@std/assert@1';

import { AiUnavailable, BadJson, GROQ_MODELS, GROQ_URL, groqJson } from './groq.ts';

const KEY = 'test-key';
const messages = [
  { role: 'system' as const, content: 'Reply in JSON. SECRET-PROMPT-TEXT' },
  { role: 'user' as const, content: '{"text":"chai 20"}' },
];

type Seen = { url: string; init: RequestInit; body: Record<string, unknown> };

function stubFetch(responses: Array<Response | Error>) {
  const seen: Seen[] = [];
  const fetch = ((url: string | URL | Request, init?: RequestInit) => {
    seen.push({ url: String(url), init: init ?? {}, body: JSON.parse(String(init?.body)) });
    const next = responses.shift();
    if (!next) throw new Error('unexpected extra fetch');
    return next instanceof Error ? Promise.reject(next) : Promise.resolve(next);
  }) as typeof globalThis.fetch;
  return { fetch, seen };
}

const completion = (content: string) =>
  new Response(JSON.stringify({ choices: [{ message: { role: 'assistant', content } }] }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });

Deno.test('models are tried in GROQ_MODELS order', () => {
  assertEquals(GROQ_MODELS, ['openai/gpt-oss-120b', 'openai/gpt-oss-20b']);
});

Deno.test('request shape: URL, JSON mode, bearer key', async () => {
  const { fetch, seen } = stubFetch([completion('{"a":1}')]);
  const out = await groqJson(messages, { apiKey: KEY, fetch });
  assertEquals(out, { a: 1 });
  assertEquals(seen.length, 1);
  assertEquals(seen[0].url, GROQ_URL);
  assertEquals(GROQ_URL, 'https://api.groq.com/openai/v1/chat/completions');
  assertEquals(seen[0].init.method, 'POST');
  const headers = new Headers(seen[0].init.headers);
  assertEquals(headers.get('Authorization'), 'Bearer test-key');
  assertEquals((seen[0].body.response_format as { type: string }).type, 'json_object');
  assertEquals(seen[0].body.model, GROQ_MODELS[0]);
  assertEquals(seen[0].body.messages, messages);
  assert(seen[0].init.signal instanceof AbortSignal, 'each call has a timeout');
});

Deno.test('first model 429 -> second model used', async () => {
  const { fetch, seen } = stubFetch([new Response('slow down', { status: 429 }), completion('{"b":2}')]);
  assertEquals(await groqJson(messages, { apiKey: KEY, fetch }), { b: 2 });
  assertEquals(seen.map((s) => s.body.model), [...GROQ_MODELS]);
});

Deno.test('5xx and network errors fall through to the next model', async () => {
  for (const first of [new Response('', { status: 503 }), new TypeError('network down')]) {
    const { fetch, seen } = stubFetch([first, completion('{"c":3}')]);
    assertEquals(await groqJson(messages, { apiKey: KEY, fetch }), { c: 3 });
    assertEquals(seen.length, 2);
  }
});

Deno.test('all models fail -> AiUnavailable', async () => {
  const { fetch, seen } = stubFetch([new Response('', { status: 429 }), new Response('', { status: 500 })]);
  await assertRejects(() => groqJson(messages, { apiKey: KEY, fetch }), AiUnavailable);
  assertEquals(seen.length, 2);
});

Deno.test('a bad key (401) is not retried on other models', async () => {
  const { fetch, seen } = stubFetch([new Response('invalid api key', { status: 401 })]);
  await assertRejects(() => groqJson(messages, { apiKey: KEY, fetch }), AiUnavailable);
  assertEquals(seen.length, 1);
});

Deno.test('missing key -> AiUnavailable without any request', async () => {
  const { fetch, seen } = stubFetch([]);
  await assertRejects(() => groqJson(messages, { apiKey: '', fetch }), AiUnavailable);
  assertEquals(seen.length, 0);
});

Deno.test('non-JSON content -> BadJson after trying the fallback model', async () => {
  const { fetch, seen } = stubFetch([completion('not json'), completion('still not json')]);
  await assertRejects(() => groqJson(messages, { apiKey: KEY, fetch }), BadJson);
  assertEquals(seen.length, 2);
});

Deno.test('non-JSON from the first model, JSON from the second -> second result', async () => {
  const { fetch } = stubFetch([completion('nope'), completion('{"d":4}')]);
  assertEquals(await groqJson(messages, { apiKey: KEY, fetch }), { d: 4 });
});

Deno.test('malformed completion envelope -> BadJson', async () => {
  const { fetch } = stubFetch([
    new Response('{"choices":[]}', { status: 200 }),
    new Response('<html>', { status: 200 }),
  ]);
  await assertRejects(() => groqJson(messages, { apiKey: KEY, fetch }), BadJson);
});

Deno.test('error messages never contain the key, the prompt or the upstream body', async () => {
  const cases: Array<Array<Response | Error>> = [
    [new Response(`bad key ${KEY}`, { status: 401 })],
    [new Response(`echo ${KEY}`, { status: 500 }), new TypeError(`fetch failed ${KEY}`)],
    [completion(`${KEY} SECRET-PROMPT-TEXT`), completion(`${KEY}`)],
  ];
  for (const responses of cases) {
    const { fetch } = stubFetch(responses);
    const err = await groqJson(messages, { apiKey: KEY, fetch }).then(
      () => null,
      (e: unknown) => e as Error,
    );
    assert(err, 'expected a rejection');
    const text = `${err.name} ${err.message} ${String(err.stack)} ${JSON.stringify(err)}`;
    assertFalse(text.includes(KEY), text);
    assertFalse(text.includes('SECRET-PROMPT-TEXT'), text);
    assertFalse('cause' in err, 'no upstream cause attached');
  }
});

Deno.test('temperature: the default, or what the task asks for, including 0', async () => {
  for (const [temperature, sent] of [[undefined, 0.3], [0, 0]] as const) {
    const { fetch, seen } = stubFetch([completion('{}')]);
    await groqJson(messages, { apiKey: KEY, fetch, temperature });
    assertEquals(seen[0].body.temperature, sent);
  }
});
