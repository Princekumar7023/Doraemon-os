import { assert, assertEquals, assertThrows } from 'jsr:@std/assert@1';

import { AI_TASKS, buildMessages, isAiTask, temperatureFor } from './prompts.ts';

Deno.test('the ten tasks shared with the app', () => {
  assertEquals([...AI_TASKS].sort(), [
    'assistant',
    'briefing',
    'estimate_meal',
    'learning_card',
    'mail_digest',
    'news_digest',
    'parse_expenses',
    'saving_tips',
    'suggest',
    'web_search',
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
    briefing: ['lines', 'nudge'],
    learning_card: ['topic', 'title', 'lines', 'recentTitles'],
    saving_tips: ['tips'],
    mail_digest: ['items', 'importance', 'needsAction', 'summary'],
    web_search: ['answer'],
    suggest: ['cards', 'ref', 'title', 'why', 'steps', 'facts', 'starts_on'],
    news_digest: ['items', 'line'],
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

Deno.test('the briefing talks about the day, not in lists of numbers, and only counts habits', () => {
  const sys = buildMessages('briefing', {})[0].content;
  assert(sys.includes('never a list or a report'));
  assert(sys.includes('At most one number'));
  assert(sys.includes('exactly one clear sentence'));
  assert(sys.includes('Never repeat a task title word for word'));
  assert(/random typing/.test(sys));
  assert(sys.includes('never a habit by name'));
});

Deno.test('the briefing may name a bill that is due, and never an amount', () => {
  const sys = buildMessages('briefing', {})[0].content;
  for (const key of ['bills', 'dueIn3Days', 'overdue']) assert(sys.includes(key), key);
  assert(sys.includes('never state or guess an amount'));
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

const assistantPrompt = () => buildMessages('assistant', {})[0].content;

Deno.test('assistant only proposes: it never says something is already done', () => {
  const sys = assistantPrompt();
  assert(/never say or imply that something is done, saved, added or cleared/i.test(sys));
  for (const phrase of ['kar diya', 'add ho gaya', 'save ho gaya', 'clear ho gaya']) {
    assert(sys.includes(phrase), phrase);
  }
  assert(/pending tense/i.test(sys));
  assert(sys.includes('Ye add kar doon? Neeche Confirm dabao.'));
});

Deno.test('assistant says it cannot clear, delete or change, and points to Nayi chat', () => {
  const sys = assistantPrompt();
  assert(/cannot clear the chat, delete anything or change saved items/i.test(sys));
  assert(/one short line/i.test(sys));
  assert(sys.includes('"Nayi chat"'));
});

Deno.test('assistant: food with no price is a meal; an expense needs an amount', () => {
  const sys = assistantPrompt();
  assert(/food or drink with no price is log_meal, not create_expense/i.test(sys));
  assert(/create_expense needs a money amount/i.test(sys));
  assert(/ask one short question/i.test(sys));
});

Deno.test('assistant: a meal is only its description, and the reply gives no calories', () => {
  const sys = assistantPrompt();
  assert(sys.includes('{"type":"log_meal","description":string}'));
  assert(!/"calories"/.test(sys));
  assert(/do not give calories or say they are set/i.test(sys));
});

Deno.test('saving_tips reads two months of category totals and budgets, and only suggests', () => {
  const sys = buildMessages('saving_tips', {})[0].content;
  for (const key of ['thisMonth', 'lastMonth', 'spentByCategory', 'budgets', 'levers', 'action', 'saveLow', 'saveHigh', 'category', 'limit', 'Overall']) {
    assert(sys.includes(key), key);
  }
  assert(/still running/i.test(sys));
  assert(/never say a budget or goal has been changed/i.test(sys));
  assert(/not financial advice/i.test(sys));
  assert(!/income/i.test(sys));
});

Deno.test('saving_tips asks for something new, not the figures back', () => {
  const sys = buildMessages('saving_tips', {})[0].content;
  assert(/at most 3 tips/i.test(sys));
  assert(/biggest lever first/i.test(sys));
  assert(/one concrete small thing/i.test(sys));
  assert(/action has no amounts at all/i.test(sys));
  assert(/rough, modest range/i.test(sys));
  assert(/do not preach, blame or shame/i.test(sys));
});

Deno.test('assistant flags live questions, and states no live fact itself', () => {
  const sys = assistantPrompt();
  assert(sys.includes('"live":boolean'));
  assert(sys.includes('never state such a fact yourself'));
});

Deno.test('assistant: note and yaad rakhna are notes; yaad dilana is a task', () => {
  const sys = assistantPrompt();
  assert(sys.includes('yaad rakhna) is create_note, never create_task'));
  assert(sys.includes('yaad dilana, remind me) is create_task'));
  assert(sys.includes('never say one has started'));
});

Deno.test('estimate_meal also asks for the macros of each item, and not to invent them', () => {
  const sys = buildMessages('estimate_meal', { text: '2 roti' })[0].content;
  for (const field of ['protein_g', 'carbs_g', 'fat_g', 'fibre_g']) assert(sys.includes(field), field);
  assert(/leave a field out when you cannot estimate it/i.test(sys));
});
