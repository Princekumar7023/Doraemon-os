/** Merchants, category trends, the spend calendar and the top expenses. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import type { PropsWithChildren } from 'react';

import { heatLevel, lastMonthSpend, merchantName, monthChange, topExpenses, topMerchants } from '@/features/money/insights';
import { setHideAmounts } from '@/lib/privacy';

import MoneyTab from '../app/(tabs)/money';
import { createFakeMoneyTables } from '../test-utils/fake-money-tables';
import { createFakeTransactionsTable } from '../test-utils/fake-transactions-table';

jest.setTimeout(30_000);

const mockTable = createFakeTransactionsTable();
const mockMoney = createFakeMoneyTables();
jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: (name: string) => (name === 'transactions' ? mockTable.from(name) : mockMoney.from(name)),
  },
}));
jest.mock('@expo/ui/community/datetime-picker', () => ({ __esModule: true, default: () => null }));

const TODAY = '2026-12-14';
let client: QueryClient;

const press = async (testID: string) => {
  await fireEvent.press(screen.getByTestId(testID));
};

async function open(tab: string) {
  await renderRouter(
    { index: MoneyTab },
    {
      wrapper: ({ children }: PropsWithChildren) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    },
  );
  await waitFor(() => expect(screen.getByTestId('money-text')).toBeOnTheScreen());
  await waitFor(() => expect(screen.queryAllByTestId(/-loading$/)).toEqual([]));
  await press(`tab-${tab}`);
}

const row = (occurred_on: string, amount: number, note = '', extra = {}) => ({
  kind: 'expense' as const,
  category: 'Food',
  occurred_on,
  amount,
  note,
  ...extra,
});

beforeEach(async () => {
  mockTable.reset();
  mockMoney.reset();
  await AsyncStorage.clear();
  setHideAmounts(false);
  jest.useFakeTimers({ now: new Date('2026-12-14T06:00:00Z') });
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
});

afterEach(() => {
  client.clear();
  jest.useRealTimers();
});

describe('sums', () => {
  it('drops trailing numbers from a description, but not a name made of them', () => {
    expect(merchantName('  Zomato   #4521 ')).toBe('Zomato');
    expect(merchantName('zomato 2')).toBe('zomato');
    expect(merchantName('Zomato (3)')).toBe('Zomato');
    expect(merchantName('Amazon (Prime)')).toBe('Amazon (Prime)');
    expect(merchantName('Dr. Rao.')).toBe('Dr. Rao.');
    expect(merchantName('7-11')).toBe('7-11');
    expect(merchantName('   ')).toBe('');
  });

  it('groups merchants whatever the capitals, biggest first', () => {
    const rows = [
      row('2026-12-10', 0.2, 'Zomato 2'),
      row('2026-12-09', 0.1, 'ZOMATO #1'),
      row('2026-12-08', 500, 'Amazon'),
      row('2026-11-08', 900, 'Zomato'),
      row('2026-12-07', 50, ''),
      { ...row('2026-12-07', 9999, 'Zomato'), kind: 'income' as const },
    ];
    expect(topMerchants(rows, '2026-12').map(({ name, count, total }) => [name, count, total])).toEqual([
      ['Amazon', 1, 500],
      ['Zomato', 2, 0.3],
    ]);
  });

  it('compares a running month with the same days of the last one', () => {
    const rows = [row('2026-11-14', 100), row('2026-11-15', 900), row('2026-12-01', 150)];
    expect(lastMonthSpend(rows, 'Food', '2026-12', TODAY)).toBe(100);
    expect(lastMonthSpend(rows, 'Food', '2026-12', '2027-01-05')).toBe(1000);
  });

  it('always says which way it went', () => {
    expect(monthChange(150, 100)).toEqual({ direction: 'up', text: 'Up 50% vs last month' });
    expect(monthChange(75, 100)).toEqual({ direction: 'down', text: 'Down 25% vs last month' });
    expect(monthChange(100, 100)?.text).toBe('Same as last month');
    expect(monthChange(100.01, 100)?.text).toBe('Up <1% vs last month');
    expect(monthChange(10, 0)?.text).toBe('Up, pichhle mahine kuch nahi');
    expect(monthChange(0, 0)).toBeNull();
  });

  it('has five steps of intensity, and the three biggest expenses', () => {
    expect([0, 1, 200, 201, 1000].map((amount) => heatLevel(amount, 1000))).toEqual([0, 1, 1, 2, 5]);
    const rows = [1, 4, 2, 3].map((amount) => row('2026-12-02', amount));
    expect(topExpenses(rows, '2026-12').map((one) => one.amount)).toEqual([4, 3, 2]);
  });
});

it('lists the merchants and, on a tap, their entries', async () => {
  const first = mockTable.add(row(TODAY, 300, 'Zomato 1'));
  mockTable.add(row('2026-12-02', 200, 'zomato 2'));
  mockTable.add(row('2026-12-02', 100, 'Chai'));
  await open('merchants');

  expect(screen.getByTestId('merchant-total-zomato')).toHaveTextContent('₹500');
  expect(screen.queryByTestId(`edit-${first.id}`)).not.toBeOnTheScreen();
  await press('merchant-zomato');
  expect(screen.getByTestId(`edit-${first.id}`)).toBeOnTheScreen();

  await press('toggle-hide');
  expect(screen.getByTestId('merchant-total-zomato')).toHaveTextContent('₹ ••••');
});

it('gives each spent category a six month line and says up or down', async () => {
  mockTable.add(row('2026-12-03', 150));
  mockTable.add(row('2026-11-03', 100));
  mockTable.add(row('2026-11-04', 80, '', { category: 'Transport' }));
  await open('categories');

  expect(screen.getByTestId('category-change-Food')).toHaveTextContent('Up 50% vs last month');
  expect(screen.getByTestId('category-change-Transport')).toHaveTextContent('Down 100% vs last month');
  expect(screen.queryByTestId('category-trend-Rent')).not.toBeOnTheScreen();
});

it('shows the month as a heatmap and lists a tapped day', async () => {
  const big = mockTable.add(row('2026-12-03', 1000, 'Rent'));
  mockTable.add(row('2026-12-05', 100, 'Chai'));
  await open('trends');

  expect(screen.getByTestId('heat-fill-2026-12-03-5')).toBeOnTheScreen();
  expect(screen.getByTestId('heat-fill-2026-12-05-1')).toBeOnTheScreen();
  expect(screen.getByTestId('heat-2026-12-20')).toBeDisabled();
  expect(screen.getByTestId('heat-2026-12-03').props.accessibilityLabel).toBe('3 Dec: ₹1,000 kharch, level 5 of 5');

  await press('heat-2026-12-03');
  expect(within(screen.getByTestId('day-entries')).getByTestId(`edit-${big.id}`)).toBeOnTheScreen();
  await press('heat-2026-12-04');
  expect(screen.getByText('Is din koi entry nahi.')).toBeOnTheScreen();

  expect(within(screen.getByTestId('top-expenses')).getByText('Rent')).toBeOnTheScreen();
});
