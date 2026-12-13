/**
 * The Assistant: what the model may propose, what the app sends it, and that nothing is saved
 * before Confirm. In-memory tables and a fake AI; no network, no Supabase project.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import type { PropsWithChildren } from 'react';
import { Alert, StyleSheet, type AlertButton } from 'react-native';

import { applyAction, parseAssistantReply, validateActions } from '@/features/assistant/actions';
import { buildContext, chatInput } from '@/features/assistant/context';
import { findFood, kcalFor } from '@/features/health/foods';
import { AiBadResponseError, AiOfflineError, AiQuotaError, AiUnavailableError } from '@/lib/ai';
import { setHideAmounts } from '@/lib/privacy';

import AssistantRoute from '../app/(tabs)/assistant';
import { createFakeAssistantDb } from '../test-utils/fake-assistant-db';
import { DENIED_ERROR, NETWORK_ERROR } from '../test-utils/errors';
import { glows } from '../test-utils/glows';

jest.setTimeout(20_000);

const mockDb = createFakeAssistantDb();
jest.mock('@/lib/supabase', () => ({
  supabase: { from: (name: string) => mockDb.from(name) },
}));

const mockCallAi = jest.fn();
jest.mock('@/lib/ai', () => ({
  ...jest.requireActual('@/lib/ai'),
  callAi: (...args: unknown[]) => mockCallAi(...args),
}));

// The real applyAction, watched: the screen must call it only from Confirm.
const mockApply = jest.fn();
jest.mock('@/features/assistant/actions', () => {
  const actual = jest.requireActual('@/features/assistant/actions');
  return { ...actual, applyAction: (...args: unknown[]) => mockApply(...args) };
});
const realApply: typeof applyAction = jest.requireActual('@/features/assistant/actions').applyAction;

jest.mock('@expo/ui/community/datetime-picker', () => ({ __esModule: true, default: () => null }));

// 12:00 IST on 13 December 2026.
const NOW = new Date('2026-12-13T06:30:00Z');
const TODAY = '2026-12-13';

let client: QueryClient;

beforeEach(() => {
  mockDb.reset();
  mockCallAi.mockReset();
  mockApply.mockReset();
  mockApply.mockImplementation(realApply);
  jest.useFakeTimers({ now: NOW });
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
});

afterEach(() => {
  client.clear();
  jest.useRealTimers();
});

// ---------------------------------------------------------------------------------------------
// What the model may propose

const TASK = { type: 'create_task', title: 'Dentist', due_at: '2026-12-14T17:00:00+05:30', priority: 1 };
const WATER = { type: 'log_water', ml: 500 };
const EXPENSE = { type: 'create_expense', kind: 'expense', amount: 200, category: 'Food', note: 'chai' };

describe('validateActions', () => {
  it('drops what is not allowed or out of bounds', () => {
    expect(
      validateActions(
        [
          { type: 'delete_everything' },
          { type: 'log_water', ml: -1 },
          { type: 'log_water', ml: 100000 },
          { type: 'log_water', ml: 2001 },
          { type: 'log_water', ml: 2.5 },
          { type: 'create_expense', kind: 'expense', amount: 0, category: 'Food', note: '' },
          { type: 'create_expense', kind: 'expense', amount: -50, category: 'Food', note: '' },
          { type: 'create_expense', kind: 'expense', amount: 1e12, category: 'Food', note: '' },
          { type: 'create_expense', kind: 'refund', amount: 50, category: 'Food', note: '' },
          { type: 'create_task', title: '   ' },
          { type: 'create_note', title: '', body: '  ' },
          { type: 'log_meal', description: '' },
          { type: 'delete_task', id: 'x' },
          'log_water',
          null,
        ],
        TODAY,
      ),
    ).toEqual([]);
  });

  it('keeps valid actions and stops at 5', () => {
    const kept = validateActions([TASK, WATER, EXPENSE, WATER, WATER, WATER, WATER], TODAY);
    expect(kept).toHaveLength(5);
    expect(kept[0]).toEqual({
      type: 'create_task',
      title: 'Dentist',
      due_at: '2026-12-14T11:30:00.000Z',
      priority: 1,
    });
    expect(kept[1]).toEqual({ type: 'log_water', ml: 500 });
    expect(kept[2]).toEqual({
      type: 'create_expense',
      kind: 'expense',
      amount: 200,
      category: 'Food',
      note: 'chai',
      date: TODAY,
    });
  });

  it('is not an array: nothing', () => {
    expect(validateActions({ type: 'log_water', ml: 250 }, TODAY)).toEqual([]);
    expect(validateActions(undefined, TODAY)).toEqual([]);
  });

  it('repairs what it safely can, using the money limits', () => {
    const [expense, task] = validateActions(
      [
        { type: 'create_expense', kind: 'expense', amount: 99.999, category: 'Crypto', note: 'x', date: '2027-01-01' },
        { type: 'create_task', title: 'Call', due_at: 'next week', priority: 9 },
      ],
      TODAY,
    );
    expect(expense).toMatchObject({ amount: 100, category: 'Other', date: TODAY });
    expect(task).toEqual({ type: 'create_task', title: 'Call', priority: 2 });
  });

  it('drops a due date far in the past or the future', () => {
    const [old, far] = validateActions(
      [
        { type: 'create_task', title: 'Old', due_at: '1999-01-01T10:00:00+05:30' },
        { type: 'create_task', title: 'Far', due_at: '2040-01-01T10:00:00+05:30' },
      ],
      TODAY,
    );
    expect(old).not.toHaveProperty('due_at');
    expect(far).not.toHaveProperty('due_at');
  });

  it('never keeps the calories the model wrote for a meal, or any field it made up', () => {
    const [meal, water] = validateActions(
      [
        { type: 'log_meal', description: '2 roti, dal', calories: 99999 },
        { type: 'log_water', ml: 250, user_id: 'someone-else', id: 'fixed', source: 'manual' },
      ],
      TODAY,
    );
    expect(meal).toEqual({ type: 'log_meal', description: '2 roti, dal' });
    expect(water).toEqual({ type: 'log_water', ml: 250 });
  });
});

describe('parseAssistantReply', () => {
  it('needs an object with a reply or actions', () => {
    expect(() => parseAssistantReply('hello', TODAY)).toThrow();
    expect(() => parseAssistantReply(null, TODAY)).toThrow();
    expect(() => parseAssistantReply({ reply: 42 }, TODAY)).toThrow();
    expect(() => parseAssistantReply({}, TODAY)).toThrow();
  });

  it('keeps a trimmed, bounded reply and only valid actions', () => {
    const result = parseAssistantReply(
      { reply: `  ${'a'.repeat(5000)}  `, actions: [{ type: 'delete_everything' }, WATER] },
      TODAY,
    );
    expect(result.reply.length).toBeLessThanOrEqual(2000);
    expect(result.actions).toEqual([{ type: 'log_water', ml: 500 }]);
  });

  it('accepts actions with no words', () => {
    expect(parseAssistantReply({ actions: [WATER] }, TODAY)).toEqual({
      reply: '',
      actions: [{ type: 'log_water', ml: 500 }],
    });
  });
});

// ---------------------------------------------------------------------------------------------
// What the app tells the model

const task = (title: string, extra: Record<string, unknown> = {}) => ({
  id: title,
  title,
  notes: null,
  due_at: null,
  priority: 2 as const,
  done_at: null,
  ...extra,
});

describe('buildContext', () => {
  it('stays under 2000 characters however much there is', () => {
    const tasks = Array.from({ length: 300 }, (_, i) => task(`Task number ${i} ${'x'.repeat(200)}`));
    const transactions = Array.from({ length: 300 }, (_, i) => ({
      id: `t${i}`,
      kind: 'expense' as const,
      amount: 100 + i,
      category: 'Food',
      note: 'n'.repeat(200),
      occurred_on: TODAY,
      source: 'manual' as const,
    }));
    const water = Array.from({ length: 50 }, (_, i) => ({ id: `w${i}`, ml: 250, logged_at: NOW.toISOString() }));
    const meals = Array.from({ length: 50 }, (_, i) => ({
      id: `m${i}`,
      description: 'd'.repeat(500),
      calories: 300,
      estimated: true,
      logged_at: NOW.toISOString(),
    }));
    const text = buildContext({ tasks, transactions, water, meals, today: TODAY });
    expect(text.length).toBeLessThanOrEqual(2000);
    expect(text).toContain(TODAY);
  });

  it('leaves out soft-deleted and finished tasks', () => {
    const text = buildContext({
      tasks: [
        task('Buy milk'),
        task('Secret deleted plan', { deleted_at: '2026-12-12T10:00:00Z' }),
        task('Already done', { done_at: '2026-12-12T10:00:00Z' }),
      ],
      transactions: [],
      water: [],
      meals: [],
      today: TODAY,
    });
    expect(text).toContain('Buy milk');
    expect(text).not.toContain('Secret deleted plan');
    expect(text).not.toContain('Already done');
  });

  it("adds up today's water, meals and spend in India's day", () => {
    const text = buildContext({
      tasks: [],
      transactions: [
        { id: 'a', kind: 'expense', amount: 200, category: 'Food', note: 'chai', occurred_on: TODAY, source: 'manual' },
        { id: 'b', kind: 'expense', amount: 999, category: 'Food', note: 'old', occurred_on: '2026-12-01', source: 'manual' },
      ],
      water: [
        { id: 'w1', ml: 500, logged_at: '2026-12-12T19:00:00Z' }, // 00:30 IST on the 13th
        { id: 'w2', ml: 700, logged_at: '2026-12-12T18:00:00Z' }, // 23:30 IST on the 12th
      ],
      meals: [],
      today: TODAY,
    });
    expect(text).toMatch(/water today: 500 ml/i);
    expect(text).toMatch(/spent today: ₹200(?![.,0-9])/i);
  });
});

describe('chatInput', () => {
  it('sends the last 10 messages, each bounded, with the context and the date', () => {
    const history = Array.from({ length: 14 }, (_, i) => ({
      role: i % 2 ? ('assistant' as const) : ('user' as const),
      content: `m${i} ${'y'.repeat(3000)}`,
    }));
    const input = chatInput(history, 'CTX', TODAY);
    expect(input.messages).toHaveLength(10);
    expect(input.messages[0].content.startsWith('m4')).toBe(true);
    expect(input.messages.every((m) => m.content.length <= 1000)).toBe(true);
    expect(input).toMatchObject({ context: 'CTX', today: TODAY });
    expect(JSON.stringify(input).length).toBeLessThan(20_000);
  });
});

// ---------------------------------------------------------------------------------------------
// Saving after Confirm

const ID = '11111111-1111-4111-8111-111111111111';

describe('applyAction', () => {
  it('saves money with source ai and the IST date', async () => {
    await realApply({ type: 'create_expense', kind: 'expense', amount: 200, category: 'Food', note: 'chai', date: TODAY }, ID);
    expect(mockDb.rows.transactions).toEqual([
      expect.objectContaining({ id: ID, kind: 'expense', amount: 200, category: 'Food', note: 'chai', occurred_on: TODAY, source: 'ai' }),
    ]);
  });

  it('saves a task, a note, water and a meal into their own tables', async () => {
    await realApply({ type: 'create_task', title: 'Dentist', due_at: '2026-12-14T11:30:00.000Z', priority: 1 }, 'a');
    await realApply({ type: 'create_note', title: 'Idea', body: 'Body' }, 'b');
    await realApply({ type: 'log_water', ml: 500 }, 'c');
    await realApply({ type: 'log_meal', description: '2 roti', calories: 240, estimated: false, items: [] }, 'd');
    expect(mockDb.rows.tasks).toEqual([expect.objectContaining({ id: 'a', title: 'Dentist', due_at: '2026-12-14T11:30:00.000Z', priority: 1 })]);
    expect(mockDb.rows.notes).toEqual([expect.objectContaining({ id: 'b', title: 'Idea', body: 'Body', folder: 'Inbox' })]);
    expect(mockDb.rows.water_logs).toEqual([expect.objectContaining({ id: 'c', ml: 500 })]);
    expect(mockDb.rows.meal_logs).toEqual([expect.objectContaining({ id: 'd', description: '2 roti', calories: 240, estimated: false })]);
  });

  it('saves once even when the same proposal is confirmed twice', async () => {
    await realApply({ type: 'log_water', ml: 500 }, ID);
    await realApply({ type: 'log_water', ml: 500 }, ID);
    expect(mockDb.rows.water_logs).toHaveLength(1);
  });

  it('checks again before saving and refuses what is out of bounds', async () => {
    await expect(realApply({ type: 'log_water', ml: 0 } as never, ID)).rejects.toThrow();
    await expect(realApply({ type: 'delete_everything' } as never, ID)).rejects.toThrow();
    await expect(
      realApply({ type: 'log_meal', description: 'x', calories: 99999, estimated: true, items: [] }, ID),
    ).rejects.toThrow();
    expect(mockDb.writes).toEqual([]);
  });

  it('passes on the database error', async () => {
    mockDb.writeError = DENIED_ERROR;
    await expect(realApply({ type: 'log_water', ml: 500 }, ID)).rejects.toMatchObject({ code: '42501' });
  });
});

// ---------------------------------------------------------------------------------------------
// The screen

type Answers = Partial<Record<'assistant' | 'estimate_meal', unknown>>;

/** Answers like the real `callAi`: runs the app's validator over what the model sent. */
function aiAnswers(answers: Answers) {
  mockCallAi.mockImplementation(async (task: keyof Answers, _input: unknown, validate: (raw: unknown) => unknown) => {
    const raw = answers[task];
    if (raw instanceof Error) throw raw;
    try {
      return validate(raw);
    } catch {
      throw new AiBadResponseError();
    }
  });
}

async function renderScreen() {
  await renderRouter(
    { index: AssistantRoute },
    {
      wrapper: ({ children }: PropsWithChildren) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    },
  );
  await waitFor(() => expect(screen.getByTestId('chat-input')).toBeOnTheScreen());
}

const press = async (testID: string) => {
  await fireEvent.press(screen.getByTestId(testID));
};

async function say(text: string) {
  await fireEvent.changeText(screen.getByTestId('chat-input'), text);
  await press('chat-send');
}

const assistantCalls = () => mockCallAi.mock.calls.filter(([task]) => task === 'assistant');

describe('the empty chat', () => {
  it('greets with the orb and example sentences', async () => {
    await renderScreen();
    expect(screen.getByText('Kya karna hai aaj?')).toBeOnTheScreen();
    expect(screen.getByTestId('orb-idle')).toBeOnTheScreen();
    expect(screen.getAllByTestId(/^suggestion-/).length).toBeGreaterThanOrEqual(3);
  });

  it('fills the input from a chip without sending', async () => {
    await renderScreen();
    const chip = screen.getByTestId('suggestion-0');
    const text = within(chip).getByText(/./).props.children as string;
    await fireEvent.press(chip);
    expect(screen.getByTestId('chat-input').props.value).toBe(text);
    expect(mockCallAi).not.toHaveBeenCalled();
  });

  it('cannot send nothing', async () => {
    await renderScreen();
    expect(screen.getByTestId('chat-send')).toBeDisabled();
    await fireEvent.changeText(screen.getByTestId('chat-input'), '   ');
    expect(screen.getByTestId('chat-send')).toBeDisabled();
  });
});

describe('asking', () => {
  it('shows the message, thinks, then shows the reply', async () => {
    let answer!: (value: unknown) => void;
    mockCallAi.mockImplementation((_task, _input, validate: (raw: unknown) => unknown) =>
      new Promise((resolve) => {
        answer = (raw) => resolve(validate(raw));
      }),
    );
    await renderScreen();
    await say('Aaj kitna kharch hua?');

    expect(screen.getByText('Aaj kitna kharch hua?')).toBeOnTheScreen();
    expect(screen.getByText('Soch raha hoon...')).toBeOnTheScreen();
    expect(screen.getByTestId('orb-thinking')).toBeOnTheScreen();
    expect(screen.getByTestId('chat-input').props.value).toBe('');

    await act(async () => answer({ reply: 'Aaj ₹200 kharch hue.', actions: [] }));
    expect(await screen.findByText('Aaj ₹200 kharch hue.')).toBeOnTheScreen();
    expect(screen.queryByText('Soch raha hoon...')).toBeNull();
    expect(screen.getByTestId('orb-idle')).toBeOnTheScreen();
    expect(screen.queryByText('Kya karna hai aaj?')).toBeNull();
  });

  it('sends the chat so far, the context and the IST date to the assistant task', async () => {
    mockDb.rows.tasks.push(task('Buy milk'));
    aiAnswers({ assistant: { reply: 'Theek hai.', actions: [] } });
    await renderScreen();
    await say('pehla');
    await screen.findByText('Theek hai.');
    await say('doosra');
    await waitFor(() => expect(assistantCalls()).toHaveLength(2));

    const [, input] = assistantCalls()[1] as [string, { messages: { role: string; content: string }[]; context: string; today: string }];
    expect(input.today).toBe(TODAY);
    expect(input.messages).toEqual([
      { role: 'user', content: 'pehla' },
      { role: 'assistant', content: 'Theek hai.' },
      { role: 'user', content: 'doosra' },
    ]);
    expect(input.context).toContain('Buy milk');
  });

  it.each([
    ['quota used up', new AiQuotaError(), /AI limit khatam/],
    ['offline', new AiOfflineError(), /Internet nahi hai/],
    ['AI down', new AiUnavailableError(), /AI abhi available nahi/],
  ])('%s: says so, dims the orb and gives the text back', async (_name, error, words) => {
    aiAnswers({ assistant: error });
    await renderScreen();
    await say('200 ka chai');
    expect(await screen.findByText(words)).toBeOnTheScreen();
    expect(screen.getByTestId('orb-dim')).toBeOnTheScreen();
    expect(screen.getByTestId('chat-input').props.value).toBe('200 ka chai');
    expect(mockApply).not.toHaveBeenCalled();
  });

  it('a reply that is not valid JSON saves nothing and says so', async () => {
    aiAnswers({ assistant: 'not json at all' });
    await renderScreen();
    await say('200 ka chai');
    expect(await screen.findByText(/AI ka jawab samajh nahi aaya/)).toBeOnTheScreen();
    expect(screen.queryByTestId('proposal-confirm')).toBeNull();
    expect(mockDb.writes).toEqual([]);
  });

  it('shows only the allowed actions the model proposed', async () => {
    aiAnswers({ assistant: { reply: 'Ye raha.', actions: [{ type: 'delete_everything' }, WATER] } });
    await renderScreen();
    await say('paani');
    await screen.findByText('Ye raha.');
    expect(screen.getAllByTestId('proposal-confirm')).toHaveLength(1);
    expect(screen.getByText('500 ml')).toBeOnTheScreen();
  });
});

async function proposeTask() {
  aiAnswers({ assistant: { reply: 'Task bana doon?', actions: [TASK] } });
  await renderScreen();
  await say('kal 5 baje dentist ka task daalo');
  await screen.findByText('Task bana doon?');
}

describe('a proposal', () => {
  it('is never saved on arrival; Confirm saves it exactly once', async () => {
    await proposeTask();
    expect(screen.getByText('Dentist')).toBeOnTheScreen();
    expect(screen.getByText(/Tomorrow, 5:00 PM/)).toBeOnTheScreen();
    expect(mockApply).not.toHaveBeenCalled();
    expect(mockDb.writes).toEqual([]);

    await press('proposal-confirm');
    await press('proposal-confirm').catch(() => {});
    await waitFor(() => expect(screen.getByTestId('proposal-saved')).toBeOnTheScreen());
    expect(mockApply).toHaveBeenCalledTimes(1);
    expect(mockApply.mock.calls[0][0]).toEqual({
      type: 'create_task',
      title: 'Dentist',
      due_at: '2026-12-14T11:30:00.000Z',
      priority: 1,
    });
    expect(mockDb.rows.tasks).toHaveLength(1);
  });

  it('a double tap while saving still saves once', async () => {
    let finish!: () => void;
    mockApply.mockImplementation(
      (...args: Parameters<typeof applyAction>) =>
        new Promise<void>((resolve) => {
          finish = () => void realApply(...args).then(resolve);
        }),
    );
    await proposeTask();
    const confirm = screen.getByTestId('proposal-confirm');
    await fireEvent.press(confirm);
    await fireEvent.press(confirm);
    await act(async () => finish());
    await waitFor(() => expect(screen.getByTestId('proposal-saved')).toBeOnTheScreen());
    expect(mockApply).toHaveBeenCalledTimes(1);
  });

  it('Cancel never saves and dims the card', async () => {
    await proposeTask();
    await press('proposal-cancel');
    expect(mockApply).not.toHaveBeenCalled();
    expect(screen.getByTestId('proposal-cancelled')).toBeOnTheScreen();
    expect(screen.queryByTestId('proposal-confirm')).toBeNull();
  });

  it('can be edited before Confirm, and the edit is what is saved', async () => {
    await proposeTask();
    await press('proposal-edit');
    await fireEvent.changeText(screen.getByTestId('edit-title'), 'Dentist, Dr Rao');
    await press('priority-3');
    await press('proposal-confirm');
    await waitFor(() => expect(screen.getByTestId('proposal-saved')).toBeOnTheScreen());
    expect(mockApply.mock.calls[0][0]).toMatchObject({ title: 'Dentist, Dr Rao', priority: 3 });
  });

  it('an edit that cannot be saved holds Confirm back and says why', async () => {
    aiAnswers({ assistant: { reply: 'Kharcha?', actions: [EXPENSE] } });
    await renderScreen();
    await say('200 ka chai');
    await screen.findByText('Kharcha?');
    expect(screen.getByText('-₹200')).toBeOnTheScreen();
    await press('proposal-edit');
    await fireEvent.changeText(screen.getByTestId('edit-amount'), 'abc');
    expect(screen.getByTestId('proposal-confirm')).toBeDisabled();
    expect(screen.getByText(/Amount/)).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByTestId('edit-amount'), '250');
    await press('proposal-confirm');
    await waitFor(() => expect(screen.getByTestId('proposal-saved')).toBeOnTheScreen());
    expect(mockDb.rows.transactions).toEqual([
      expect.objectContaining({ amount: 250, category: 'Food', note: 'chai', source: 'ai', occurred_on: TODAY }),
    ]);
  });

  it('a failed save shows the real error, keeps the edit, and a retry saves once', async () => {
    await proposeTask();
    await press('proposal-edit');
    await fireEvent.changeText(screen.getByTestId('edit-title'), 'Dentist at 5');
    mockDb.writeError = DENIED_ERROR;
    await press('proposal-confirm');
    const error = await screen.findByTestId('proposal-error');
    expect(error).toHaveTextContent(/Server ne mana kar diya \(code 42501\)/);
    expect(error).not.toHaveTextContent(/internet/i);
    expect(screen.getByTestId('edit-title').props.value).toBe('Dentist at 5');

    mockDb.writeError = null;
    await press('proposal-confirm');
    await waitFor(() => expect(screen.getByTestId('proposal-saved')).toBeOnTheScreen());
    expect(mockDb.rows.tasks).toEqual([expect.objectContaining({ title: 'Dentist at 5' })]);
  });

  it('a save that got no answer is called an internet problem', async () => {
    await proposeTask();
    mockDb.writeError = NETWORK_ERROR;
    await press('proposal-confirm');
    expect(await screen.findByTestId('proposal-error')).toHaveTextContent(/internet/i);
  });
});

describe('a meal proposal', () => {
  const ROTI = { name: 'roti', qty: 2, unit: 'piece', grams: 500, calories: 999 };

  it('takes calories from the food table, never from the model', async () => {
    aiAnswers({
      assistant: { reply: 'Meal log karun?', actions: [{ type: 'log_meal', description: '2 roti', calories: 99999 }] },
      estimate_meal: { items: [ROTI], total: 999 },
    });
    await renderScreen();
    await say('2 roti khayi');
    await screen.findByText('Meal log karun?');

    const kcal = kcalFor(findFood('roti')!, 80);
    expect(await screen.findByText(`roti · ${kcal} kcal`)).toBeOnTheScreen();
    expect(mockCallAi).toHaveBeenCalledWith('estimate_meal', { text: '2 roti' }, expect.any(Function));
    expect(mockDb.writes).toEqual([]);

    await press('proposal-confirm');
    await waitFor(() => expect(screen.getByTestId('proposal-saved')).toBeOnTheScreen());
    expect(mockDb.rows.meal_logs).toEqual([
      expect.objectContaining({ description: '2 roti', calories: kcal, estimated: false }),
    ]);
  });

  it('cannot be confirmed while its calories could not be worked out', async () => {
    aiAnswers({
      assistant: { reply: 'Meal?', actions: [{ type: 'log_meal', description: '2 roti', calories: 300 }] },
      estimate_meal: new AiQuotaError(),
    });
    await renderScreen();
    await say('2 roti');
    await screen.findByText('Meal?');
    expect(await screen.findByTestId('meal-estimate-error')).toHaveTextContent(/AI limit khatam/);
    expect(screen.getByTestId('proposal-confirm')).toBeDisabled();
    expect(mockDb.writes).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------
// The header

/** Expo's floating tools button (the gear): 52 dp wide, 16 dp in from the right edge. */
const TOOLS_BUTTON_REACH = 52 + 16;

describe('the header', () => {
  const SUBTITLE = 'Sirf sujhav. Confirm ke bina kuch save nahi hota.';

  it('stays clear of the floating gear, and wraps rather than cuts at large font sizes', async () => {
    await proposeTask();
    const header = StyleSheet.flatten(screen.getByTestId('assistant-header').props.style);
    expect(header.paddingRight).toBeGreaterThanOrEqual(TOOLS_BUTTON_REACH);

    const subtitle = screen.getByText(SUBTITLE);
    expect(subtitle.props.numberOfLines).toBeUndefined();
    expect(subtitle.props.maxFontSizeMultiplier).toBeUndefined();
    // The title shares its row with two other things, so it stops growing before it breaks.
    expect(screen.getByRole('header', { name: 'Assistant' }).props.maxFontSizeMultiplier).toBe(1.3);
  });
});

// ---------------------------------------------------------------------------------------------
// Nayi chat

const QUESTION = 'Khuli suggestions hat jayengi. Nayi chat shuru karein?';

describe('Nayi chat', () => {
  let alert: jest.SpyInstance;
  let buttons: AlertButton[];

  beforeEach(() => {
    buttons = [];
    alert = jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, shown) => {
      buttons = shown ?? [];
    });
  });
  afterEach(() => alert.mockRestore());

  const answer = async (label: string) => {
    const button = buttons.find((item) => item.text === label);
    expect(button).toBeDefined();
    await act(async () => button!.onPress?.());
  };

  const expectEmptyChat = () => {
    expect(screen.getByText('Kya karna hai aaj?')).toBeOnTheScreen();
    expect(screen.getByTestId('orb-idle')).toBeOnTheScreen();
    expect(screen.queryByTestId('proposal')).toBeNull();
    expect(screen.queryByTestId('proposal-saved')).toBeNull();
    expect(screen.queryByTestId('new-chat')).toBeNull();
  };

  it('is a labelled 48 dp button, shown only once there is a chat', async () => {
    aiAnswers({ assistant: { reply: 'Theek hai.', actions: [] } });
    await renderScreen();
    expect(screen.queryByTestId('new-chat')).toBeNull();

    await say('hello');
    await screen.findByText('Theek hai.');
    expect(screen.getByRole('button', { name: 'Nayi chat' })).toBe(screen.getByTestId('new-chat'));
    const target = StyleSheet.flatten(screen.getByTestId('new-chat').props.style);
    expect(target).toMatchObject({ width: 48, height: 48 });
  });

  it('clears a chat with nothing open straight away, and the next message starts afresh', async () => {
    aiAnswers({ assistant: { reply: 'Theek hai.', actions: [] } });
    await renderScreen();
    await say('pehla');
    await screen.findByText('Theek hai.');

    await press('new-chat');
    expect(alert).not.toHaveBeenCalled();
    expect(screen.queryByText('pehla')).toBeNull();
    expectEmptyChat();

    await say('doosra');
    await waitFor(() => expect(assistantCalls()).toHaveLength(2));
    const [, input] = assistantCalls()[1] as [string, { messages: unknown[] }];
    expect(input.messages).toEqual([{ role: 'user', content: 'doosra' }]);
  });

  it('asks before dropping an open proposal; Cancel keeps it, the other drops it unsaved', async () => {
    await proposeTask();

    await press('new-chat');
    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert.mock.calls[0][1]).toBe(QUESTION);
    await answer('Cancel');
    expect(screen.getByTestId('proposal-confirm')).toBeOnTheScreen();

    await press('new-chat');
    await answer('Nayi chat');
    expectEmptyChat();
    expect(mockApply).not.toHaveBeenCalled();
    expect(mockDb.writes).toEqual([]);
  });

  it('leaves what was already saved, and drops only what was still open', async () => {
    aiAnswers({ assistant: { reply: 'Dono?', actions: [WATER, TASK] } });
    await renderScreen();
    await say('paani aur task');
    await screen.findByText('Dono?');
    await fireEvent.press(screen.getAllByTestId('proposal-confirm')[0]);
    await screen.findByTestId('proposal-saved');
    const writes = mockDb.writes.length;

    await press('new-chat');
    await answer('Nayi chat');
    expectEmptyChat();
    expect(mockApply).toHaveBeenCalledTimes(1);
    expect(mockDb.writes).toHaveLength(writes);
    expect(mockDb.rows.water_logs).toEqual([expect.objectContaining({ ml: 500 })]);
    expect(mockDb.rows.tasks).toEqual([]);
  });

  it.each(['proposal-confirm', 'proposal-cancel'])('does not ask once the proposal is settled (%s)', async (button) => {
    await proposeTask();
    await press(button);
    await screen.findByTestId(button === 'proposal-confirm' ? 'proposal-saved' : 'proposal-cancelled');
    await press('new-chat');
    expect(alert).not.toHaveBeenCalled();
    expectEmptyChat();
  });

  it('waits while the assistant is still answering', async () => {
    mockCallAi.mockImplementation(() => new Promise(() => {}));
    await renderScreen();
    await say('hello');
    expect(screen.getByTestId('new-chat')).toBeDisabled();
  });

  it('waits while a save is running, so a failure is never hidden', async () => {
    let fail!: () => void;
    mockApply.mockImplementation(
      () =>
        new Promise<void>((_resolve, reject) => {
          fail = () => reject(NETWORK_ERROR);
        }),
    );
    await proposeTask();
    await press('proposal-confirm');
    expect(screen.getByTestId('new-chat')).toBeDisabled();

    await act(async () => fail());
    expect(await screen.findByTestId('proposal-error')).toBeOnTheScreen();
    expect(screen.getByTestId('new-chat')).toBeEnabled();
    await press('new-chat');
    expect(alert.mock.calls[0][1]).toBe(QUESTION);
  });
});

// ---------------------------------------------------------------------------------------------
// One glow besides the orb

describe('the glow', () => {
  it('is on the orb, and on Send once something is typed', async () => {
    await renderScreen();
    expect(glows()).toHaveLength(1);
    await fireEvent.changeText(screen.getByTestId('chat-input'), 'hello');
    expect(glows()).toHaveLength(2);
  });

  it('is on one Confirm at a time, and moves to Send while typing', async () => {
    aiAnswers({ assistant: { reply: 'Dono?', actions: [WATER, TASK] } });
    await renderScreen();
    await say('paani aur task');
    await screen.findByText('Dono?');
    const glowing = () =>
      screen.getAllByTestId('proposal-confirm').filter(
        (button) => within(button).queryAllByTestId('glow', { includeHiddenElements: true }).length > 0,
      );
    expect(glows()).toHaveLength(2);
    expect(glowing()).toEqual([screen.getAllByTestId('proposal-confirm')[0]]);

    await fireEvent.changeText(screen.getByTestId('chat-input'), 'aur');
    expect(glows()).toHaveLength(2);
    expect(glowing()).toEqual([]);
  });
});

describe('with amounts hidden', () => {
  afterEach(async () => {
    await act(async () => setHideAmounts(false));
  });

  it('masks replies, proposals and the saved line, and Edit still shows the figure', async () => {
    aiAnswers({ assistant: { reply: 'Aaj ₹900 kharch hue. Ye add kar doon?', actions: [EXPENSE] } });
    await act(async () => setHideAmounts(true));
    await renderScreen();
    await say('chai');
    await screen.findByTestId('proposal');

    expect(screen.getByText('Aaj ₹ •••• kharch hue. Ye add kar doon?')).toBeOnTheScreen();
    expect(screen.getByLabelText('Aaj amount hidden kharch hue. Ye add kar doon?')).toBeOnTheScreen();
    expect(screen.getByText('-₹ ••••')).toBeOnTheScreen();
    expect(screen.getByLabelText('-amount hidden')).toBeOnTheScreen();
    expect(screen.queryByText(/₹\s?\d/)).toBeNull();

    await press('proposal-edit');
    expect(screen.getByTestId('edit-amount').props.value).toBe('200');

    await press('proposal-confirm');
    await screen.findByText('Saved: -₹ •••• Food');
    expect(screen.getByLabelText('Saved: -amount hidden Food')).toBeOnTheScreen();
    // What is saved is the real amount.
    expect(mockDb.rows.transactions[0]).toMatchObject({ amount: 200 });
  });
});
