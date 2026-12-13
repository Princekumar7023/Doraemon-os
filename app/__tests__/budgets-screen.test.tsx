/** Setting, changing and removing budgets, reached from Money. In-memory tables. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import type { PropsWithChildren } from 'react';
import { Alert, BackHandler, type AlertButton } from 'react-native';

import { setHideAmounts } from '@/lib/privacy';

import MoneyTab from '../app/(tabs)/money';
import { DENIED_ERROR } from '../test-utils/errors';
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
jest.mock('@expo/ui/community/datetime-picker', () => ({ __esModule: true, default: () => null }));

jest.setTimeout(30_000);

const NOW = new Date('2026-12-13T06:30:00Z');

let client: QueryClient;
let back: Parameters<typeof BackHandler.addEventListener>[1][];

const press = async (testID: string) => {
  await fireEvent.press(screen.getByTestId(testID));
};
const type = async (testID: string, text: string) => {
  await fireEvent.changeText(screen.getByTestId(testID), text);
};
const shows = (testID: string, text: string) =>
  expect(within(screen.getByTestId(testID)).getByText(text)).toBeOnTheScreen();
const hardwareBack = () => act(async () => void back.at(-1)!({} as never));
const budgets = () => mockMoney.rows.budgets;

async function openBudgets() {
  await renderRouter(
    { index: MoneyTab },
    {
      wrapper: ({ children }: PropsWithChildren) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    },
  );
  await waitFor(() => expect(screen.queryAllByTestId(/-loading$/)).toEqual([]));
  await press('open-budgets');
  // A failed load is tried again as the screen opens.
  await waitFor(() => expect(screen.queryAllByTestId(/-loading$/)).toEqual([]));
}

beforeEach(() => {
  mockTable.reset();
  mockMoney.reset();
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

describe('budgets', () => {
  it('lists the whole month and every category, set or not', async () => {
    mockMoney.budget('Food', 5000);
    await openBudgets();

    expect(screen.getByRole('header', { name: 'Budget aur bachat' })).toBeOnTheScreen();
    expect(screen.getAllByTestId(/^budget-row-/)).toHaveLength(11);
    shows('budget-row-Overall', 'Poora mahina');
    shows('budget-row-Overall', 'Set karo');
    shows('budget-row-Food', '₹5,000');
  });

  it('sets the whole-month budget, which the ring then uses', async () => {
    mockTable.add({ occurred_on: '2026-12-01', amount: 500, category: 'Food' });
    await openBudgets();
    await press('budget-row-Overall');
    expect(screen.getByTestId('budget-save')).toBeDisabled();

    await type('budget-amount', '2,000');
    expect(glows()).toHaveLength(1);
    await press('budget-save');

    await waitFor(() => expect(screen.getByTestId('budget-row-Overall')).toBeOnTheScreen());
    shows('budget-row-Overall', '₹2,000');
    expect(budgets()).toEqual([{ category: 'Overall', monthly_limit: 2000, deleted_at: null }]);

    await press('budgets-back');
    shows('figure-budget', '₹2,000');
    expect(screen.getByText('25% of budget used')).toBeOnTheScreen();
  });

  it('changes a budget in place', async () => {
    mockMoney.budget('Food', 5000);
    await openBudgets();
    await press('budget-row-Food');
    expect(screen.getByTestId('budget-amount').props.value).toBe('5000');

    await type('budget-amount', '4500');
    await press('budget-save');
    await waitFor(() => shows('budget-row-Food', '₹4,500'));
    expect(budgets()).toHaveLength(1);
  });

  it.each(['', '0', '-5', 'abc', '99999999999'])('refuses a limit of "%s"', async (text) => {
    await openBudgets();
    await press('budget-row-Rent');
    await type('budget-amount', text);
    expect(screen.getByTestId('budget-save')).toBeDisabled();
    await press('budget-save');
    expect(mockMoney.writes).toEqual([]);
  });

  it('removes a budget softly, after asking, and can set it again', async () => {
    let buttons: AlertButton[] = [];
    jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, shown) => {
      buttons = shown ?? [];
    });
    mockMoney.budget('Food', 5000);
    await openBudgets();
    await press('budget-row-Food');
    await press('budget-remove');
    expect(mockMoney.writes).toEqual([]);
    await act(async () => buttons[1].onPress!());

    await waitFor(() => shows('budget-row-Food', 'Set karo'));
    expect(budgets()[0].deleted_at).not.toBeNull();

    await press('budget-row-Food');
    expect(screen.queryByTestId('budget-remove')).toBeNull();
    await type('budget-amount', '300');
    await press('budget-save');
    await waitFor(() => shows('budget-row-Food', '₹300'));
    expect(budgets()).toEqual([{ category: 'Food', monthly_limit: 300, deleted_at: null }]);
  });

  it('saves once on a double tap', async () => {
    await openBudgets();
    await press('budget-row-Food');
    await type('budget-amount', '100');
    const button = screen.getByTestId('budget-save');
    await act(async () => {
      void fireEvent.press(button);
      void fireEvent.press(button);
    });
    await waitFor(() => expect(screen.queryByTestId('budget-amount')).toBeNull());
    expect(mockMoney.writes).toHaveLength(1);
  });

  it('keeps what was typed when saving fails, and a retry does not add a second', async () => {
    await openBudgets();
    await press('budget-row-Food');
    await type('budget-amount', '100');
    mockMoney.loseNextReply = true;
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    await press('budget-save');

    await waitFor(() => expect(screen.getByTestId('budget-form-error')).toHaveTextContent(/Internet/));
    expect(screen.getByTestId('budget-amount').props.value).toBe('100');
    await press('budget-save');
    await waitFor(() => expect(screen.queryByTestId('budget-amount')).toBeNull());
    expect(budgets()).toHaveLength(1);
  });

  it('goes back one step at a time with the back button', async () => {
    await openBudgets();
    await press('budget-row-Food');
    await hardwareBack();
    expect(screen.queryByTestId('budget-amount')).toBeNull();
    expect(screen.getByTestId('budget-row-Food')).toBeOnTheScreen();

    await hardwareBack();
    expect(screen.queryByTestId('budget-row-Food')).toBeNull();
    expect(screen.getByTestId('month-label')).toBeOnTheScreen();
  });

  it('says budgets could not load, with a retry, rather than "not set"', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    mockMoney.error = DENIED_ERROR;
    await openBudgets();

    expect(screen.queryByTestId('budget-row-Food')).toBeNull();
    expect(screen.getByTestId('budgets-error')).toHaveTextContent(/Budget load nahi hua/);
    mockMoney.error = null;
    await press('budgets-retry');
    await waitFor(() => expect(screen.getByTestId('budget-row-Food')).toBeOnTheScreen());
  });

  it('masks the limits when amounts are hidden', async () => {
    mockMoney.budget('Food', 5000);
    await openBudgets();
    await act(async () => setHideAmounts(true));

    shows('budget-row-Food', '₹ ••••');
    expect(screen.queryByText(/₹\s?\d/)).toBeNull();
    expect(screen.getByLabelText('amount hidden')).toBeOnTheScreen();
  });
});
