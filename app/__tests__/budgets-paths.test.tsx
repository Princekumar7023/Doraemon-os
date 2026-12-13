/**
 * Every way through "Budget aur bachat" and its forms while the data is still loading, is empty,
 * holds nulls, or fails. Real screens and hooks over in-memory tables.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import type { PropsWithChildren } from 'react';
import { Alert, type AlertButton } from 'react-native';

import { setHideAmounts } from '@/lib/privacy';

import MoneyTab from '../app/(tabs)/money';
import { DENIED_ERROR } from '../test-utils/errors';
import { createFakeMoneyTables } from '../test-utils/fake-money-tables';
import { createFakeTransactionsTable } from '../test-utils/fake-transactions-table';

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
let buttons: AlertButton[];

const press = async (testID: string) => {
  await fireEvent.press(screen.getByTestId(testID));
};
const type = async (testID: string, text: string) => {
  await fireEvent.changeText(screen.getByTestId(testID), text);
};
const loaded = () => waitFor(() => expect(screen.queryAllByTestId(/-loading$/)).toEqual([]));
const tick = () => act(() => jest.advanceTimersByTimeAsync(100));
const section = (testID: string) => within(screen.getByTestId(testID));
const failWrites = () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  mockMoney.error = DENIED_ERROR;
};

async function openMoney() {
  await renderRouter(
    { index: MoneyTab },
    {
      wrapper: ({ children }: PropsWithChildren) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    },
  );
}
async function openBudgets() {
  await openMoney();
  await loaded();
  await press('open-budgets');
  await loaded();
}

beforeEach(() => {
  mockTable.reset();
  mockMoney.reset();
  mockCallAi.mockReset();
  buttons = [];
  jest.useFakeTimers({ now: NOW });
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
  jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, shown) => {
    buttons = shown ?? [];
  });
});

afterEach(async () => {
  await act(async () => setHideAmounts(false));
  await AsyncStorage.clear();
  client.clear();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('while loading', () => {
  it('offers no form before there is data to fill it with', async () => {
    mockMoney.hang = true;
    mockTable.hang = true;
    await openMoney();
    await press('open-budgets');
    await tick();

    expect(screen.getByTestId('budgets-loading')).toBeOnTheScreen();
    expect(screen.getByTestId('goal-loading')).toBeOnTheScreen();
    expect(screen.getByTestId('tips-loading')).toBeOnTheScreen();
    expect(screen.queryAllByTestId(/^budget-row-/)).toEqual([]);
    for (const testID of ['goal-new', 'goal-add', 'goal-edit', 'tips-get']) {
      expect(screen.queryByTestId(testID)).toBeNull();
    }
  });

  it('opens the goal and budget forms while the entries are still loading', async () => {
    mockTable.hang = true;
    await openMoney();
    await press('open-budgets');
    await tick();

    expect(screen.getByTestId('tips-loading')).toBeOnTheScreen();
    await press('goal-new');
    expect(screen.getByTestId('goal-name')).toBeOnTheScreen();
    await press('goal-cancel');
    await press('budget-row-Food');
    expect(screen.getByTestId('budget-amount').props.value).toBe('');
  });
});

describe('with nothing saved', () => {
  it('opens and closes every form', async () => {
    await openBudgets();
    expect(section('tips').getByText(/Abhi kharch ka data nahi hai/)).toBeOnTheScreen();

    await press('budget-row-Overall');
    expect(screen.getByTestId('budget-amount').props.value).toBe('');
    expect(screen.queryByTestId('budget-remove')).toBeNull();
    await press('budget-cancel');

    await press('goal-new');
    expect(screen.queryByTestId('goal-saved')).toBeNull();
    expect(screen.queryByTestId('goal-remove')).toBeNull();
    await press('goal-cancel');
    expect(screen.getByTestId('goal-new')).toBeOnTheScreen();
  });
});

describe('a goal with no date', () => {
  beforeEach(() => {
    mockMoney.goal({ target: 1000, saved: 250, target_date: null });
  });

  it('can be added to and edited, amounts shown or hidden', async () => {
    await openBudgets();
    await act(async () => setHideAmounts(true));
    await press('goal-add');
    await type('goal-add-amount', '10');
    expect(screen.getByText('Naya total: ₹ ••••')).toBeOnTheScreen();
    await press('goal-add-cancel');

    await press('goal-edit');
    expect(screen.getByTestId('goal-name').props.value).toBe('Phone');
    expect(screen.queryByTestId('goal-date-clear')).toBeNull();
    await press('goal-save');
    await waitFor(() => expect(screen.getByTestId('goal-add')).toBeOnTheScreen());
  });
});

describe('a save that fails', () => {
  it('keeps the new goal form and says why', async () => {
    await openBudgets();
    await press('goal-new');
    await type('goal-name', 'Bike');
    await type('goal-target', '500');
    failWrites();
    await press('goal-save');

    await waitFor(() => expect(screen.getByTestId('goal-form-error')).toHaveTextContent(/Save nahi hua/));
    expect(screen.getByTestId('goal-name').props.value).toBe('Bike');
  });

  it.each([
    ['the edit', 'goal-edit', 'goal-save'],
    ['the added money', 'goal-add', 'goal-add-save'],
  ])('keeps the form for %s', async (_name, open, save) => {
    mockMoney.goal({ target: 1000, saved: 250 });
    await openBudgets();
    await press(open);
    if (open === 'goal-add') await type('goal-add-amount', '10');
    failWrites();
    await press(save);

    await waitFor(() => expect(screen.getByTestId('goal-form-error')).toHaveTextContent(/Save nahi hua/));
    expect(screen.getByTestId(save)).toBeEnabled();
  });

  it('keeps the goal when deleting it fails', async () => {
    mockMoney.goal();
    await openBudgets();
    await press('goal-edit');
    await press('goal-remove');
    failWrites();
    await act(async () => buttons[1].onPress!());

    await waitFor(() => expect(screen.getByTestId('goal-form-error')).toBeOnTheScreen());
    expect(mockMoney.rows.savings_goals[0].deleted_at).toBeNull();
  });

  it('keeps the budget when removing it fails', async () => {
    mockMoney.budget('Food', 500);
    await openBudgets();
    await press('budget-row-Food');
    await press('budget-remove');
    failWrites();
    await act(async () => buttons[1].onPress!());

    await waitFor(() => expect(screen.getByTestId('budget-form-error')).toBeOnTheScreen());
    expect(mockMoney.rows.budgets[0].deleted_at).toBeNull();
  });

  it('keeps the suggestion preview, which had no budget before it', async () => {
    mockTable.add({ occurred_on: '2026-12-05', amount: 400, category: 'Food' });
    mockCallAi.mockImplementation(async (_task, _input, validate) =>
      validate({ tips: [{ text: 'Bahar ka khana kam karo.', category: 'Food', limit: 300 }] }),
    );
    await openBudgets();
    await press('tips-get');
    await tick();
    await press('tip-apply-0');
    expect(screen.getByText('Abhi: set nahi')).toBeOnTheScreen();
    failWrites();
    await press('tip-confirm');

    await waitFor(() => expect(screen.getByTestId('tip-error')).toHaveTextContent(/Save nahi hua/));
    expect(screen.getByTestId('tip-confirm')).toBeEnabled();
  });
});

describe('a load that fails', () => {
  it('still opens the goal form when only the entries fail', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    mockTable.error = DENIED_ERROR;
    await openBudgets();

    expect(section('tips').getByText(/Data load nahi hua/)).toBeOnTheScreen();
    await press('goal-new');
    expect(screen.getByTestId('goal-name')).toBeOnTheScreen();
  });

  it('offers no form for the parts that did not load', async () => {
    failWrites();
    await openBudgets();

    expect(screen.getByTestId('goal-error')).toBeOnTheScreen();
    expect(screen.getByTestId('budgets-error')).toBeOnTheScreen();
    expect(screen.queryByTestId('goal-new')).toBeNull();
    expect(screen.queryAllByTestId(/^budget-row-/)).toEqual([]);
  });
});
