/** The Bills tab: add, pay and see it in Money, against in-memory tables. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import type { PropsWithChildren } from 'react';

import { setHideAmounts } from '@/lib/privacy';

import MoneyTab from '../app/(tabs)/money';
import { createFakeMoneyTables } from '../test-utils/fake-money-tables';
import { createFakeTransactionsTable } from '../test-utils/fake-transactions-table';
import { glows } from '../test-utils/glows';

jest.setTimeout(30_000);

const mockTable = createFakeTransactionsTable();
const mockMoney = createFakeMoneyTables();
jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: (name: string) => (name === 'transactions' ? mockTable.from(name) : mockMoney.from(name)),
    rpc: (name: string, args: Record<string, unknown>) => mockMoney.rpc(name, args, mockTable),
  },
}));
jest.mock('@expo/ui/community/datetime-picker', () => ({ __esModule: true, default: () => null }));

let client: QueryClient;

const press = async (testID: string) => {
  await fireEvent.press(screen.getByTestId(testID));
};
const type = async (testID: string, text: string) => {
  await fireEvent.changeText(screen.getByTestId(testID), text);
};

async function openBills() {
  await renderRouter(
    { index: MoneyTab },
    {
      wrapper: ({ children }: PropsWithChildren) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    },
  );
  await waitFor(() => expect(screen.getByTestId('money-text')).toBeOnTheScreen());
  await press('tab-bills');
  await waitFor(() => expect(screen.queryAllByTestId(/-loading$/)).toEqual([]));
}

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

it('shows the mascot when there is none, and adds one', async () => {
  await openBills();
  expect(screen.getByText('Koi bill baaki nahi.')).toBeOnTheScreen();

  await press('bill-new');
  await type('bill-name', ' Bijli ');
  await type('bill-amount', '850');
  expect(glows()).toHaveLength(1);
  await press('bill-save');

  await waitFor(() => expect(screen.getByTestId('bill-Bijli')).toBeOnTheScreen());
  expect(mockMoney.rows.bills[0]).toMatchObject({
    name: 'Bijli',
    amount: 850,
    due_on: '2026-12-14',
    first_due_on: '2026-12-14',
    repeat_rule: 'monthly',
    remind_days: 1,
    category: 'Bills',
  });
});

it('lists the nearest first with its status and the week total', async () => {
  mockMoney.bill('Rent', '2027-01-05', { amount: 9000 });
  mockMoney.bill('Gas', '2026-12-10', { amount: 100 });
  mockMoney.bill('Net', '2026-12-14', { amount: 500 });
  await openBills();

  const names = screen.getAllByTestId(/^bill-status-/).map((node) => node.props.testID);
  expect(names).toEqual(['bill-status-Gas', 'bill-status-Net', 'bill-status-Rent']);
  expect(screen.getByTestId('bill-status-Gas')).toHaveTextContent('Overdue · 4 din late');
  expect(screen.getByTestId('bill-status-Net')).toHaveTextContent('Aaj due hai');
  expect(screen.getByTestId('bill-status-Rent')).toHaveTextContent('22 din mein');
  expect(within(screen.getByTestId('bills-week')).getByText('₹600')).toBeOnTheScreen();
  // One glow: the add-by-text button is on another tab, and disabled while empty.
  expect(glows()).toHaveLength(1);

  await press('toggle-hide');
  expect(screen.queryByText('₹600')).not.toBeOnTheScreen();
  expect(screen.queryByText('₹9,000')).not.toBeOnTheScreen();
});

it('saves the expense only on Confirm, and moves a month-end bill on', async () => {
  mockMoney.bill('EMI', '2026-12-31', { amount: 1200, category: 'Rent' });
  await openBills();

  await press('bill-pay-EMI');
  expect(screen.getByTestId('pay-amount').props.value).toBe('1200');
  expect(screen.getByTestId('pay-note').props.value).toBe('EMI');
  expect(screen.getByTestId('pay-next')).toHaveTextContent('Agla due: 31 Jan 2027');
  expect(mockTable.rows).toHaveLength(0);
  expect(glows()).toHaveLength(1);

  await press('pay-confirm');
  await waitFor(() => expect(screen.getByTestId('bill-EMI')).toBeOnTheScreen());
  expect(mockTable.rows).toEqual([
    expect.objectContaining({
      amount: 1200,
      category: 'Rent',
      note: 'EMI',
      source: 'manual',
      occurred_on: '2026-12-14',
      account_id: 'account-cash',
    }),
  ]);
  expect(mockMoney.rows.bills[0].due_on).toBe('2027-01-31');
});

it('pays once when the reply is lost and Confirm is tapped again', async () => {
  mockMoney.bill('Fees', '2026-12-20', { repeat_rule: 'none' });
  await openBills();
  await press('bill-pay-Fees');
  mockMoney.loseNextReply = true;
  await press('pay-confirm');
  await waitFor(() => expect(screen.getByTestId('pay-error')).toBeOnTheScreen());

  await press('pay-confirm');
  await waitFor(() => expect(screen.getByText('Koi bill baaki nahi.')).toBeOnTheScreen());
  expect(mockTable.rows).toHaveLength(1);
  expect(mockMoney.payments[0].p_transaction_id).toBe(mockMoney.payments[1].p_transaction_id);
});

it('refuses a date that has already been paid', async () => {
  const bill = mockMoney.bill('Net', '2026-12-20');
  await openBills();
  await press('bill-pay-Net');
  bill.due_on = '2027-01-20';
  await press('pay-confirm');
  await waitFor(() => expect(screen.getByTestId('pay-error')).toBeOnTheScreen());
  expect(mockTable.rows).toHaveLength(0);
  expect(screen.getByTestId('pay-confirm')).toBeDisabled();
});

it('keeps a repeating bill on its first day when only the name is changed', async () => {
  mockMoney.bill('EMI', '2027-02-28', { first_due_on: '2026-12-31' });
  await openBills();
  await press('bill-EMI');
  await type('bill-name', 'Car EMI');
  await press('bill-save');
  await waitFor(() => expect(screen.getByTestId('bill-Car EMI')).toBeOnTheScreen());
  expect(mockMoney.rows.bills[0]).toMatchObject({ due_on: '2027-02-28', first_due_on: '2026-12-31' });
});
