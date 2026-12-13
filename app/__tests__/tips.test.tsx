/** AI saving suggestions on "Budget aur bachat": only totals are sent, and nothing changes alone. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import type { PropsWithChildren } from 'react';
import { BackHandler } from 'react-native';

import { tipsInput, validateTips } from '@/features/budgets/tips';
import { AiOfflineError, AiQuotaError } from '@/lib/ai';
import { setHideAmounts } from '@/lib/privacy';

import MoneyTab from '../app/(tabs)/money';
import { createFakeMoneyTables } from '../test-utils/fake-money-tables';
import { createFakeTransactionsTable } from '../test-utils/fake-transactions-table';
import { glows } from '../test-utils/glows';

const mockTable = createFakeTransactionsTable();
const mockMoney = createFakeMoneyTables();
jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: (name: string) => (name === 'transactions' ? mockTable.from(name) : mockMoney.from(name)),
  },
}));
const mockCallAi = jest.fn();
jest.mock('@/lib/ai', () => ({
  ...jest.requireActual('@/lib/ai'),
  callAi: (...args: unknown[]) => mockCallAi(...args),
}));
jest.mock('@expo/ui/community/datetime-picker', () => ({ __esModule: true, default: () => null }));

jest.setTimeout(30_000);

// 12:00 IST on 13 December.
const NOW = new Date('2026-12-13T06:30:00Z');

let client: QueryClient;
let back: Parameters<typeof BackHandler.addEventListener>[1][];

const press = async (testID: string) => {
  await fireEvent.press(screen.getByTestId(testID));
};
const section = () => within(screen.getByTestId('tips'));
const loaded = () => waitFor(() => expect(screen.queryAllByTestId(/-loading$/)).toEqual([]));
const spend = (occurred_on: string, amount: number, category = 'Food', extra = {}) =>
  mockTable.add({ occurred_on, amount, category, ...extra });

const answer = (tips: unknown[]) =>
  mockCallAi.mockImplementation(async (_task, _input, validate) => validate({ tips }));
const FOOD_TIP = { text: 'Food par is mahine zyada gaya.', category: 'Food', limit: 3000 };

async function openTips() {
  await renderRouter(
    { index: MoneyTab },
    {
      wrapper: ({ children }: PropsWithChildren) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    },
  );
  await loaded();
  await press('open-budgets');
  await loaded();
}

const ask = async () => {
  await press('tips-get');
  // Lets the answer arrive and the screen hear of it.
  await act(() => jest.advanceTimersByTimeAsync(100));
};

beforeEach(() => {
  mockTable.reset();
  mockMoney.reset();
  mockCallAi.mockReset();
  jest.useFakeTimers({ now: NOW });
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
  back = [];
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
    back.push(handler);
    return { remove: () => void back.splice(back.indexOf(handler), 1) };
  });
});

afterEach(async () => {
  await act(async () => setHideAmounts(false));
  await AsyncStorage.clear();
  client.clear();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('what the AI is sent', () => {
  it('is category totals for two months and the budgets, nothing else', () => {
    const row = (occurred_on: string, amount: number, category: string, kind = 'expense') =>
      ({ occurred_on, amount, category, kind, note: 'secret merchant', id: 'x', source: 'manual' }) as never;
    const rows = [
      row('2026-12-01', 100.1, 'Food'),
      row('2026-12-02', 0.2, 'Food'),
      row('2026-11-30', 50, 'Rent'),
      row('2026-11-13', 20, 'Food'),
      row('2026-11-14', 5, 'Food'),
      row('2026-10-01', 999, 'Bills'),
      row('2026-12-03', 5000, 'Salary', 'income'),
    ];
    expect(tipsInput(rows, [{ category: 'Overall', monthly_limit: 9000 }], '2026-12-13')).toEqual({
      today: '2026-12-13',
      thisMonth: { month: '2026-12', spentByCategory: { Food: 100.3 } },
      // Up to the 13th, as this month is: the 14th and the 30th are not in it.
      lastMonth: { month: '2026-11', spentByCategory: { Rent: 50, Food: 25 }, spentByThisDay: { Food: 20 } },
      budgets: { Overall: 9000 },
    });
  });
});

describe("the AI's answer", () => {
  it('keeps what can be shown, and at most three', () => {
    const tips = validateTips({
      tips: [
        'Plain text, as the older function answers.',
        { text: '' },
        { text: 7 },
        null,
        { text: '  Rent  ', category: 'Rent', limit: 1200.4 },
        { text: 'x'.repeat(500) },
        { text: 'fourth' },
      ],
    });
    expect(tips).toEqual([
      { text: 'Plain text, as the older function answers.' },
      { text: 'Rent', category: 'Rent', limit: 1200 },
      { text: 'x'.repeat(360) },
    ]);
  });

  it('keeps the text of a tip whose category or limit it cannot use', () => {
    const tips = validateTips({
      tips: [
        { text: 'Odd category', category: 'Yachts', limit: 5 },
        { text: 'Odd limit', category: 'Food', limit: -1 },
      ],
    });
    expect(tips).toEqual([{ text: 'Odd category' }, { text: 'Odd limit', category: 'Food' }]);
  });

  it.each([null, {}, { tips: 'spend less' }])('refuses %p', (raw) => {
    expect(() => validateTips(raw)).toThrow();
  });
});

describe('AI suggestions', () => {
  it('asks only when tapped, and says it is AI', async () => {
    spend('2026-12-05', 4000, 'Food', { note: 'biryani place' });
    answer([FOOD_TIP]);
    await openTips();
    expect(section().getByRole('header', { name: 'AI suggestion' })).toBeOnTheScreen();
    expect(mockCallAi).not.toHaveBeenCalled();

    await ask();
    expect(section().getByText(FOOD_TIP.text)).toBeOnTheScreen();
    expect(mockCallAi).toHaveBeenCalledTimes(1);
    const [task, input] = mockCallAi.mock.calls[0];
    expect(task).toBe('saving_tips');
    expect(JSON.stringify(input)).not.toContain('biryani');
    expect(mockMoney.writes).toEqual([]);
  });

  it('keeps the answer when the screen is closed and opened again', async () => {
    spend('2026-12-05', 40);
    answer([FOOD_TIP]);
    await openTips();
    await ask();
    await press('budgets-back');
    await press('open-budgets');
    expect(section().getByText(FOOD_TIP.text)).toBeOnTheScreen();
    expect(mockCallAi).toHaveBeenCalledTimes(1);
  });

  it('shows a preview before a budget is changed, and changes it only on Confirm', async () => {
    spend('2026-12-05', 4000);
    mockMoney.budget('Food', 5000);
    answer([FOOD_TIP]);
    await openTips();
    await ask();
    await press('tip-apply-0');
    expect(screen.getByText('Abhi: ₹5,000')).toBeOnTheScreen();
    expect(screen.getByText('Naya: ₹3,000')).toBeOnTheScreen();
    expect(glows()).toHaveLength(1);
    expect(mockMoney.writes).toEqual([]);

    await press('tip-cancel');
    expect(mockMoney.writes).toEqual([]);

    await press('tip-apply-0');
    await press('tip-confirm');
    await waitFor(() => expect(screen.getByTestId('tips')).toBeOnTheScreen());
    expect(mockMoney.rows.budgets).toEqual([{ category: 'Food', monthly_limit: 3000, deleted_at: null }]);
    expect(section().getByText('Yeh budget laga hua hai.')).toBeOnTheScreen();
    expect(screen.queryByTestId('tip-apply-0')).toBeNull();
  });

  it('offers no change for general advice', async () => {
    spend('2026-12-05', 40);
    answer([{ text: 'Ghar ka khana accha hai.' }]);
    await openTips();
    await ask();
    expect(screen.queryByTestId('tip-apply-0')).toBeNull();
  });

  it('does not ask with nothing spent', async () => {
    await openTips();
    expect(section().getByText('Abhi kharch ka data nahi hai. Kuch entry daalo, phir suggestion lo.')).toBeOnTheScreen();
    expect(screen.queryByTestId('tips-get')).toBeNull();
  });

  it.each([
    ['quota', new AiQuotaError(), /Aaj ki AI limit/],
    ['offline', new AiOfflineError(), /Internet nahi hai/],
  ])('says so plainly when it fails: %s', async (_name, error, words) => {
    spend('2026-12-05', 40);
    mockCallAi.mockRejectedValue(error);
    await openTips();
    await ask();
    expect(screen.getByTestId('tips-error')).toHaveTextContent(words);
    expect(mockCallAi).toHaveBeenCalledTimes(1);
  });

  it('says when nothing came back', async () => {
    spend('2026-12-05', 40);
    answer([]);
    await openTips();
    await ask();
    expect(section().getByText('Is baar koi suggestion nahi mila.')).toBeOnTheScreen();
  });

  it('is put away while amounts are hidden', async () => {
    spend('2026-12-05', 4000);
    answer([{ ...FOOD_TIP, text: 'Food par ₹4,000 gaye.' }]);
    await openTips();
    await ask();
    await act(async () => setHideAmounts(true));

    expect(screen.queryByText(/₹\s?\d/)).toBeNull();
    expect(screen.queryByTestId('tips-get')).toBeNull();
    expect(section().getByText('Amount chhupe hain. Suggestion ke liye pehle amount dikhao.')).toBeOnTheScreen();
  });
});
