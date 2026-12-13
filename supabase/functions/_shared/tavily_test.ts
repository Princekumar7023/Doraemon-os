import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1';

import { SearchFailed, tavilySearch, TAVILY_TIMEOUT_MS, TAVILY_URL } from './tavily.ts';

const KEY = 'tvly-test-key';
type Sent = { url: string; init: RequestInit };

function stub(body: unknown, status = 200) {
  const sent: Sent[] = [];
  const fake = ((url: string, init: RequestInit) => {
    sent.push({ url, init });
    return Promise.resolve(new Response(typeof body === 'string' ? body : JSON.stringify(body), { status }));
  }) as unknown as typeof fetch;
  return { fake, sent };
}

const results = {
  results: [
    { title: 'Score', url: 'https://www.cricbuzz.com/a', content: 'India 250/4', score: 0.9 },
    { title: 'Bad link', url: 'javascript:alert(1)', content: 'x' },
    { title: 'No text', url: 'https://example.com/b', content: '' },
    { title: 'Long', url: 'https://example.com/c', content: 'y'.repeat(5000) },
    'nonsense',
  ],
};

Deno.test('sends the query and the key in the header, and keeps only usable results', async () => {
  const { fake, sent } = stub(results);
  const found = await tavilySearch('india score', { apiKey: KEY, fetch: fake });

  assertEquals(sent[0].url, TAVILY_URL);
  assertEquals(new Headers(sent[0].init.headers).get('authorization'), `Bearer ${KEY}`);
  assertEquals(JSON.parse(sent[0].init.body as string), {
    query: 'india score',
    search_depth: 'basic',
    max_results: 5,
    include_answer: false,
  });
  assertEquals(found.map((r) => r.url), ['https://www.cricbuzz.com/a', 'https://example.com/c']);
  assertEquals(found[1].content.length, 600);
});

Deno.test('the timeout is 8 seconds, and a slow answer fails', async () => {
  assertEquals(TAVILY_TIMEOUT_MS, 8000);
  const slow = ((_url: string, init: RequestInit) =>
    new Promise((_resolve, reject) => {
      init.signal!.addEventListener('abort', () => reject(new DOMException('timed out', 'TimeoutError')));
    })) as unknown as typeof fetch;

  await assertRejects(() => tavilySearch('q', { apiKey: KEY, fetch: slow, timeoutMs: 20 }), SearchFailed);
});

Deno.test('every failure is SearchFailed, and never carries the key', async () => {
  const offline = (() => Promise.reject(new TypeError(`cannot reach ${KEY}`))) as unknown as typeof fetch;
  const cases = [
    stub('{}', 401).fake,
    stub('{}', 432).fake,
    stub('not json').fake,
    stub({ results: 'x' }).fake,
    stub({ results: [] }).fake,
    offline,
  ];
  for (const fake of cases) {
    const error = await assertRejects(() => tavilySearch('q', { apiKey: KEY, fetch: fake }), SearchFailed);
    assert(!String(error.message).includes(KEY));
  }
});

Deno.test('without a key nothing is sent', async () => {
  const { fake, sent } = stub(results);
  await assertRejects(() => tavilySearch('q', { apiKey: '', fetch: fake }), SearchFailed);
  assertEquals(sent.length, 0);
});
