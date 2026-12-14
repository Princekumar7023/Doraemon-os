/** Accounts, tags and split on the Money screen, against in-memory tables. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import type { PropsWithChildren } from 'react';

import { setHideAmounts } from '@/lib/privacy';

import MoneyTab from '../app/(tabs)/money';
import { CASH_ID, createFakeMoneyTables } from '../test-utils/fake-money-tables';
import { createFakeTransactionsTable } from '../test-utils/fake-transactions-table';
import { glows } from '../test-utils/glows';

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
const type = async (testID: string, text: string) => {
  await fireEvent.changeText(screen.getByTestId(testID), text);
};

async function renderScreen() {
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
}

const saved = () => waitFor(() => expect(screen.getByTestId('money-text')).toBeOnTheScreen());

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

describe('split', () => {
  it('saves only once the parts add up, and shows one row with a chip', async () => {
    await renderScreen();
    await press('money-manual');
    await type('entry-amount-0', '1000');
    await press('entry-category-Food-0');
    await press('entry-split-0');
    await type('split-amount-0-0', '700');
    expect(screen.getByText('Baaki: ₹300')).toBeOnTheScreen();
    expect(screen.getByTestId('confirm-entries')).toBeDisabled();

    await type('split-amount-0-1', '301');
    expect(screen.getByText('₹1 zyada')).toBeOnTheScreen();
    await type('split-amount-0-1', '300');
    expect(screen.getByText('Poora bat gaya')).toBeOnTheScreen();
    await press('split-category-0-1');
    await press('split-option-Health-0-1');
    await press('confirm-entries');
    await saved();

    expect(mockTable.rows).toHaveLength(1);
    expect(mockTable.rows[0]).toMatchObject({
      amount: 1000,
      category: 'Food',
      splits: [
        { category: 'Food', amount: 700 },
        { category: 'Health', amount: 300 },
      ],
    });
    await waitFor(() => expect(screen.getByTestId(`split-badge-${mockTable.rows[0].id}`)).toBeOnTheScreen());
    expect(screen.getByText('Food + Health')).toBeOnTheScreen();

    await press('tab-categories');
    expect(screen.getByTestId('legend-Health')).toBeOnTheScreen();
  });
});

describe('tags', () => {
  it('saves typed and suggested tags, filters by one and totals it', async () => {
    mockTable.add({ occurred_on: TODAY, amount: 200, note: 'cab', tags: ['office'] });
    mockTable.add({ occurred_on: '2026-11-02', amount: 50, note: 'old cab', tags: ['office'] });
    await renderScreen();
    await press('money-manual');
    await type('entry-amount-0', '300');
    await type('entry-tags-0', '#Trip ');
    expect(screen.getByTestId('entry-tag-trip-0')).toBeOnTheScreen();
    await press('entry-suggest-office-0');
    // Still being typed when Confirm is tapped: saved all the same.
    await type('entry-tags-0', 'goa');
    await press('confirm-entries');
    await saved();
    expect(mockTable.rows[2].tags).toEqual(['trip', 'office', 'goa']);

    await press('tag-office');
    const total = screen.getByTestId('tag-total');
    expect(within(total).getByText('Is mahine: Kharch ₹500 (2)')).toBeOnTheScreen();
    expect(within(total).getByText('Ab tak: Kharch ₹550 (3)')).toBeOnTheScreen();
    await press('tag-goa');
    expect(screen.queryByText('cab')).not.toBeOnTheScreen();
  });
});

describe('accounts', () => {
  it('counts old rows under Cash and moves a balance with each entry', async () => {
    mockMoney.account('SBI', { opening_balance: 5000 });
    mockTable.add({ occurred_on: '2026-11-01', amount: 100 });
    await renderScreen();
    await press('money-manual');
    await type('entry-amount-0', '250');
    await press('entry-account-SBI-0');
    await press('confirm-entries');
    await saved();
    expect(mockTable.rows[1].account_id).toBe('account-SBI');

    // The next one starts where the last one went.
    await press('money-manual');
    await waitFor(() => expect(screen.getByTestId('entry-account-SBI-0')).toBeSelected());
    await press('cancel-entries');

    await press('tab-accounts');
    expect(screen.getByTestId('balance-Cash')).toHaveTextContent('-₹100');
    expect(screen.getByTestId('balance-SBI')).toHaveTextContent('₹4,750');
    expect(within(screen.getByTestId('balances-card')).getByText('₹4,650')).toBeOnTheScreen();
  });

  it('adds an account, and removing one keeps its entries under the default', async () => {
    await renderScreen();
    await press('tab-accounts');
    await press('account-new');
    await type('account-name', ' Paytm ');
    await press('account-kind-wallet');
    await type('account-opening', '200');
    expect(glows()).toHaveLength(1);
    await press('account-save');
    await waitFor(() => expect(screen.getByTestId('balance-Paytm')).toHaveTextContent('₹200'));
    const added = mockMoney.rows.accounts[1];
    mockTable.add({ occurred_on: TODAY, amount: 30, account_id: added.id as string });

    await press('account-Cash');
    expect(screen.queryByTestId('account-remove')).not.toBeOnTheScreen();
    await press('account-cancel');
    expect(mockMoney.rows.accounts[0].id).toBe(CASH_ID);
  });

  it('is masked by the eye', async () => {
    mockMoney.account('SBI', { opening_balance: 5000 });
    await renderScreen();
    await press('tab-accounts');
    await press('toggle-hide');
    expect(screen.getByTestId('balance-SBI')).toHaveTextContent('₹ ••••');
    expect(screen.queryByText('₹5,000')).not.toBeOnTheScreen();
  });
});
