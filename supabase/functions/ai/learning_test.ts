import { assertEquals } from 'jsr:@std/assert@1';

import type { ChatMessage } from '../_shared/groq.ts';
import { handle } from './handler.ts';
import { repeatsTitle } from './learning.ts';

const INPUT = { today: '2026-12-14', interests: 'money', recentTitles: ['Compound Interest'] };

async function ask(replies: unknown[]) {
  let calls = 0;
  let refunds = 0;
  const res = await handle(
    new Request('http://localhost/ai', {
      method: 'POST',
      headers: { authorization: 'Bearer a.b.c' },
      body: JSON.stringify({ task: 'learning_card', input: INPUT }),
    }),
    {
      getUserId: () => Promise.resolve('user-1'),
      consumeQuota: () => Promise.resolve(true),
      refundQuota: () => Promise.resolve(void refunds++),
      consumeSearch: () => Promise.resolve(true),
      refundSearch: () => Promise.resolve(),
      search: () => Promise.resolve([]),
      fetchText: () => Promise.reject(new Error('unused')),
      groq: (_m: ChatMessage[]) => Promise.resolve(replies[calls++]),
    },
  );
  return { status: res.status, body: await res.json(), calls, refunds };
}

Deno.test('a title already shown counts as a repeat, whatever its case or punctuation', () => {
  assertEquals(repeatsTitle({ title: 'compound interest!' }, INPUT), true);
  assertEquals(repeatsTitle({ title: 'Index funds' }, INPUT), false);
  assertEquals(repeatsTitle({}, INPUT), false);
  assertEquals(repeatsTitle({ title: 'x' }, {}), false);
});

Deno.test('a repeated title is asked for once more', async () => {
  const out = await ask([{ title: 'Compound interest' }, { title: 'Index funds' }]);
  assertEquals([out.status, out.body.data.title, out.calls, out.refunds], [200, 'Index funds', 2, 0]);
});

Deno.test('a second repeat fails, and the call is refunded', async () => {
  const out = await ask([{ title: 'Compound Interest' }, { title: 'compound interest' }]);
  assertEquals([out.status, out.calls, out.refunds], [503, 2, 1]);
});
