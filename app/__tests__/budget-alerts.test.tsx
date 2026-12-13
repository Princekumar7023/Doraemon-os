/**
 * Budget alerts following the real saves: 80% and 100%, once each per month, and only when the
 * switch is on. In-memory tables and a fake of the Android module.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import type { PropsWithChildren } from 'react';

import { BudgetSync } from '@/features/budgets/BudgetSync';
import { useAddTransactions, useDeleteTransaction } from '@/features/money/queries';
import { queryClient } from '@/lib/queryClient';

import type { __notifications as Fake } from '../__mocks__/expo-notifications';
import { createFakeHealthTables } from '../test-utils/fake-health-tables';
import { createFakeMoneyTables } from '../test-utils/fake-money-tables';
import { createFakeTransactionsTable } from '../test-utils/fake-transactions-table';

const mockTable = createFakeTransactionsTable();
const mockMoney = createFakeMoneyTables();
const mockSettings = createFakeHealthTables();
let mockStatus = 'signedIn';
jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: (name: string) => {
      if (name === 'transactions') return mockTable.from(name);
      return name === 'user_settings' ? mockSettings.from(name) : mockMoney.from(name);
    },
  },
}));
jest.mock('@/lib/auth', () => ({ useAuth: () => ({ status: mockStatus }) }));

const fake = (Notifications as unknown as { __notifications: typeof Fake }).__notifications;
const titles = () => fake.shown.map((request) => request.content.title);

// 12:00 IST on 13 December.
const NOW = new Date('2026-12-13T06:30:00Z');

const settle = () => act(() => jest.advanceTimersByTimeAsync(100));

async function start() {
  // The app has one client; notifyBudget reads the switch through it.
  const view = await renderHook(() => ({ add: useAddTransactions(), remove: useDeleteTransaction() }), {
    wrapper: ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={queryClient}>
        <BudgetSync />
        {children}
      </QueryClientProvider>
    ),
  });
  await settle();
  return view;
}

let ids = 0;
async function spend(view: Awaited<ReturnType<typeof start>>, amount: number, category = 'Food', date = '2026-12-13') {
  const entry = { id: `e${++ids}`, kind: 'expense' as const, amount, category, note: '', date };
  await act(async () => view.result.current.add.mutate({ entries: [entry], source: 'manual' }));
  await settle();
}

let client: QueryClient;

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW });
  fake.reset();
  fake.grant();
  mockTable.reset();
  mockMoney.reset();
  mockSettings.reset();
  mockStatus = 'signedIn';
  client = queryClient;
  client.clear();
  await AsyncStorage.clear();
});

afterEach(() => {
  client.clear();
  jest.useRealTimers();
});

it('warns once at 80% and once at 100%', async () => {
  mockMoney.budget('Food', 100);
  const view = await start();
  await spend(view, 79);
  expect(titles()).toEqual([]);

  await spend(view, 1);
  expect(titles()).toEqual(['Food budget: 80% kharch ho gaya']);
  await spend(view, 5);
  expect(titles()).toHaveLength(1);

  await spend(view, 15);
  expect(titles()).toEqual(['Food budget: 80% kharch ho gaya', 'Food budget: limit poori ho gayi']);
  await spend(view, 50);
  expect(titles()).toHaveLength(2);
});

it('one expense of 90 against a budget of 100 is one warning', async () => {
  mockMoney.budget('Food', 100);
  const view = await start();
  await spend(view, 90);
  expect(titles()).toEqual(['Food budget: 80% kharch ho gaya']);
});

it('names the whole-month budget', async () => {
  mockMoney.budget('Overall', 100);
  const view = await start();
  await spend(view, 120, 'Rent');
  expect(titles()).toEqual(['Mahine ka budget: limit poori ho gayi']);
});

it('does not repeat after a delete and another crossing, or after the app restarts', async () => {
  mockMoney.budget('Food', 100);
  const view = await start();
  await spend(view, 85);
  await act(async () => view.result.current.remove.mutate(mockTable.rows[0] as never));
  await settle();
  await spend(view, 85);
  expect(titles()).toHaveLength(1);

  await view.unmount();
  client.clear();
  await start();
  expect(titles()).toHaveLength(1);
});

it('starts again in a new month', async () => {
  mockMoney.budget('Food', 100);
  const view = await start();
  await spend(view, 90);
  await view.unmount();

  // 1 January 2027 in India.
  jest.setSystemTime(new Date('2026-12-31T19:00:00Z'));
  client.clear();
  const next = await start();
  expect(titles()).toHaveLength(1);
  await spend(next, 90, 'Food', '2027-01-01');
  expect(titles()).toHaveLength(2);
});

it('says nothing with the switch off, and tells once it is on again', async () => {
  mockSettings.settings!.budget_alerts = false;
  mockMoney.budget('Food', 100);
  const view = await start();
  await spend(view, 90);
  expect(titles()).toEqual([]);

  mockSettings.settings!.budget_alerts = true;
  await act(async () => void (await client.invalidateQueries({ queryKey: ['user_settings'] })));
  await settle();
  expect(titles()).toEqual(['Food budget: 80% kharch ho gaya']);
});

it('does not count an alert Android would not show as given', async () => {
  fake.permission = { granted: false, canAskAgain: false };
  mockMoney.budget('Food', 100);
  const view = await start();
  await spend(view, 90);
  expect(titles()).toEqual([]);
  expect(await AsyncStorage.getItem('budget-alerts')).toBeNull();
});

it('reads no entries with no budget, and does nothing signed out', async () => {
  await start();
  expect(mockTable.calls).toEqual([]);

  mockStatus = 'signedOut';
  mockMoney.budget('Food', 1);
  client.clear();
  await start();
  expect(mockTable.calls).toEqual([]);
  expect(titles()).toEqual([]);
});
