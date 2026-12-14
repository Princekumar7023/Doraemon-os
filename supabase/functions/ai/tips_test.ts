import { assert, assertEquals, assertThrows } from 'jsr:@std/assert@1';

import { handle } from './handler.ts';
import { buildTips, withLevers } from './tips.ts';

const INPUT = {
  today: '2026-12-13',
  thisMonth: { month: '2026-12', spentByCategory: { Food: 4200, Transport: 900, Rent: 12000, Savings: 5000 } },
  lastMonth: {
    month: '2026-11',
    spentByCategory: { Food: 7000, Transport: 2000, Rent: 12000, Shopping: 3000 },
    spentByThisDay: { Food: 3000, Transport: 1400, Rent: 12000 },
  },
  budgets: { Food: 6000 },
};

const tip = (over: Record<string, unknown> = {}) => ({
  category: 'Food',
  action: 'Hafte mein do din ghar se tiffin le jao.',
  saveLow: 500,
  saveHigh: 800,
  ...over,
});
const built = (tips: unknown[], input: unknown = INPUT) => buildTips({ tips }, input).tips;

Deno.test('the levers: biggest first, rent last, savings never, change against the same days', () => {
  const { levers } = withLevers(INPUT) as { levers: unknown[] };
  assertEquals(levers, [
    { category: 'Food', monthly: 7000, change: 1200 },
    { category: 'Shopping', monthly: 3000, change: 0 },
    { category: 'Transport', monthly: 2000, change: -500 },
    { category: 'Rent', monthly: 12000, change: 0 },
  ]);
});

Deno.test('a tip says where the lever is, how it compares, what to do and a labelled range', () => {
  assertEquals(built([tip(), tip({ category: 'Transport', action: 'Ek din metro lo', saveLow: 150, saveHigh: 300 })]), [
    {
      category: 'Food',
      text: 'Sabse bada mauka Food mein hai. Hafte mein do din ghar se tiffin le jao. ' +
        'Pichhle mahine isi tareekh tak se ₹1,200 zyada. Andaaza: ₹500–800 mahine ki bachat.',
    },
    {
      category: 'Transport',
      text: 'Transport: Ek din metro lo. Pichhle mahine isi tareekh tak se ₹500 kam. ' +
        'Andaaza: ₹150–300 mahine ki bachat.',
    },
  ]);
});

Deno.test('a tip that only restates the input figures is dropped', () => {
  for (
    const action of [
      'Food par ₹4,200 kharch hue.',
      'Is mahine 4200 gaye.',
      'Food ka budget Rs 6000 hai.',
      'Pichhle mahine 7,000 rupaye lage the.',
      '',
      undefined,
    ]
  ) {
    assertEquals(built([tip({ action })]), [], String(action));
  }
});

Deno.test('only the sentence that quotes money is taken out', () => {
  const [made] = built([tip({ action: 'Food par ₹4,200 gaye. Raat ka khana ghar pe banao.' })]);
  assert(made.text.includes('Raat ka khana ghar pe banao.'));
  assert(!made.text.includes('4,200'));
});

Deno.test('no invented category, no cut to savings, one tip per category, at most three', () => {
  const tips = built([
    tip({ category: 'Yachts' }),
    tip({ category: 'Health' }),
    tip({ category: 'Savings' }),
    tip({ category: 'Transport' }),
    tip({ category: 'Food' }),
    tip({ category: 'Food', action: 'Doosra Food tip.' }),
    tip({ category: 'Shopping' }),
    tip({ category: 'Rent' }),
  ]);
  assertEquals(tips.map((made) => made.category), ['Food', 'Shopping', 'Transport']);
});

Deno.test('the estimate is always a rounded range, never above half the spend', () => {
  const estimate = (over: Record<string, unknown>) =>
    /Andaaza: (.*) mahine/.exec(built([tip(over)])[0]?.text ?? '')?.[1];
  assertEquals(estimate({ saveLow: 437, saveHigh: 812 }), '₹400–800');
  assertEquals(estimate({ saveLow: 800, saveHigh: 500 }), '₹500–800');
  assertEquals(estimate({ saveLow: 400, saveHigh: 400 }), '₹300–500');
  assertEquals(estimate({ saveLow: 6000, saveHigh: 9000 }), '₹2,600–3,500');
  for (const bad of [{ saveLow: 0 }, { saveHigh: -1 }, { saveLow: 'kuch' }, { saveHigh: undefined }]) {
    assertEquals(estimate(bad), undefined, JSON.stringify(bad));
  }
});

Deno.test('a budget is offered only when it is new and within the spend', () => {
  const limit = (value: unknown) => built([tip({ limit: value })])[0].limit;
  assertEquals(limit(5000.4), 5000);
  assertEquals(limit(6000), undefined);
  assertEquals(limit(9000), undefined);
  assertEquals(limit(-5), undefined);
  assertEquals(limit('5000'), undefined);
});

Deno.test('a spend that is all new is said in words, not as the total again', () => {
  const input = {
    thisMonth: { spentByCategory: { Health: 2345 } },
    lastMonth: { spentByCategory: { Food: 100 }, spentByThisDay: {} },
  };
  const [made] = built([tip({ category: 'Health', saveLow: 100, saveHigh: 200 })], input);
  assert(made.text.includes('Pichhle mahine is tareekh tak yeh kharch nahi tha.'));
  assert(!made.text.includes('2,345'));
});

Deno.test('with no last month, or an older app, no comparison is made up', () => {
  const [fresh] = built([tip()], { thisMonth: { spentByCategory: { Food: 4000 } } });
  assert(fresh.text.includes('Pichhle mahine ka data nahi hai'));

  const old = built([tip()], { ...INPUT, lastMonth: { spentByCategory: { Food: 7000 } } })[0];
  assert(!old.text.includes('Pichhle'));
});

Deno.test('the whole month can be tipped, and odd input does not throw', () => {
  const [made] = built([tip({ category: 'Overall' })]);
  assert(made.text.startsWith('Poore mahine par:'));
  // 17,100 so far against 16,400 by the same day; savings are not counted.
  assert(made.text.includes('₹700 zyada'));
  for (const input of [null, 'text', [], { thisMonth: 5 }]) {
    assertEquals(built([tip()], input), []);
  }
});

Deno.test('an answer that is not a list is an error', () => {
  for (const raw of [null, {}, { tips: 'spend less' }]) {
    assertThrows(() => buildTips(raw, INPUT));
  }
});

const call = async (answer: unknown) => {
  let sent = '';
  let refunds = 0;
  const res = await handle(
    new Request('http://localhost/ai', {
      method: 'POST',
      headers: { authorization: 'Bearer a.b.c' },
      body: JSON.stringify({ task: 'saving_tips', input: INPUT }),
    }),
    {
      getUserId: () => Promise.resolve('user-1'),
      consumeQuota: () => Promise.resolve(true),
      refundQuota: () => {
        refunds += 1;
        return Promise.resolve();
      },
      consumeSearch: () => Promise.resolve(true),
      refundSearch: () => Promise.resolve(),
      search: () => Promise.resolve([]),
      fetchText: () => Promise.reject(new Error('unused')),
      groq: (messages) => {
        sent = messages[1].content;
        return Promise.resolve(answer);
      },
    },
  );
  return { status: res.status, body: await res.json(), sent, refunds };
};

Deno.test('the function sends the levers and answers with tips the app can read', async () => {
  const { status, body, sent } = await call({ tips: [tip(), tip({ category: 'Food' })] });
  assertEquals(status, 200);
  assertEquals(JSON.parse(sent).input.levers[0].category, 'Food');
  assertEquals(body.data.tips.length, 1);
  assertEquals(Object.keys(body.data.tips[0]).sort(), ['category', 'text']);
});

Deno.test('an answer the function cannot read is refunded', async () => {
  const { status, refunds } = await call({ reply: 'no list here' });
  assertEquals(status, 503);
  assertEquals(refunds, 1);
});
