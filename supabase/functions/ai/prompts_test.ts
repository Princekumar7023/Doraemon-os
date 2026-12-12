import { assert, assertEquals, assertThrows } from 'jsr:@std/assert@1';

import { AI_TASKS, buildMessages, isAiTask, temperatureFor } from './prompts.ts';

Deno.test('the seven tasks shared with the app', () => {
  assertEquals([...AI_TASKS].sort(), [
    'assistant',
    'briefing',
    'estimate_meal',
    'learning_card',
    'mail_digest',
    'parse_expenses',
    'saving_tips',
  ]);
  assert(isAiTask('briefing'));
  assert(!isAiTask('nope'));
  assert(!isAiTask('constructor'));
  assert(!isAiTask(42));
});

Deno.test('every task: system prompt asks for JSON, INR, no invented data; input passed as data', () => {
  const shapes: Record<string, string[]> = {
    parse_expenses: ['entries', 'kind', 'amount', 'category', 'note', 'date'],
    estimate_meal: ['items', 'calories', 'total'],
    assistant: ['reply', 'actions', 'create_task', 'create_expense', 'create_note', 'log_water', 'log_meal'],
    briefing: ['greeting', 'priorities', 'summary'],
    learning_card: ['title', 'body', 'tryIt'],
    saving_tips: ['tips'],
    mail_digest: ['items', 'importance', 'needsAction', 'summary'],
  };
  for (const task of AI_TASKS) {
    const msgs = buildMessages(task, { today: '2026-12-12', text: 'chai 20' });
    assertEquals(msgs.length, 2, task);
    assertEquals(msgs[0].role, 'system');
    assertEquals(msgs[1].role, 'user');
    const sys = msgs[0].content;
    assert(/JSON/.test(sys), `${task}: mentions JSON`);
    assert(/INR/.test(sys), `${task}: mentions INR`);
    assert(/never invent/i.test(sys), `${task}: never invent data`);
    assert(/today/i.test(sys), `${task}: today's date comes from input`);
    for (const key of shapes[task]) assert(sys.includes(key), `${task}: shape key ${key}`);
    assert(msgs[1].content.includes('2026-12-12'), `${task}: input included`);
  }
});

Deno.test('parse_expenses lists the fixed categories', () => {
  const sys = buildMessages('parse_expenses', {})[0].content;
  for (const c of ['Food', 'Transport', 'Bills', 'Shopping', 'Health', 'Education', 'Entertainment', 'Rent', 'Savings', 'Salary', 'Freelance', 'Gift', 'Other']) {
    assert(sys.includes(c), c);
  }
});

Deno.test('user-facing tasks ask for Hinglish', () => {
  for (const task of ['assistant', 'briefing', 'learning_card', 'saving_tips'] as const) {
    assert(/Hinglish/.test(buildMessages(task, {})[0].content), task);
  }
});

Deno.test('unknown task throws', () => {
  // deno-lint-ignore no-explicit-any
  assertThrows(() => buildMessages('nope' as any, {}));
});

Deno.test('estimate_meal asks for items with a quantity and unit, leaving none out', () => {
  const sys = buildMessages('estimate_meal', { text: '2 roti' })[0].content;
  for (const key of ['name', 'qty', 'unit', 'size', 'grams', 'calories', 'katori', 'plate']) {
    assert(sys.includes(key), key);
  }
  assert(/never leave one out/i.test(sys));
  assert(/ignores it otherwise/i.test(sys));
});

Deno.test('reading a meal is not left to chance', () => {
  assertEquals(temperatureFor('estimate_meal'), 0);
  assertEquals(temperatureFor('assistant'), undefined);
});
