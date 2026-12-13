/** The savings goal on "Budget aur bachat": make it, add money, change it, delete it. */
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
jest.mock('expo', () => ({
  ...jest.requireActual('expo'),
  uuid: { v4: () => `id-${++mockIds}` },
}));
let mockIds = 0;

type PickerProps = {
  value: Date;
  minimumDate?: Date;
  onValueChange: (event: unknown, date: Date) => void;
};
let mockPicker: PickerProps | null = null;
jest.mock('@expo/ui/community/datetime-picker', () => ({
  __esModule: true,
  default: (props: PickerProps) => {
    mockPicker = props;
    return null;
  },
}));

jest.setTimeout(30_000);

// 12:00 IST on 13 December.
const NOW = new Date('2026-12-13T06:30:00Z');

let client: QueryClient;
let back: Parameters<typeof BackHandler.addEventListener>[1][];
let buttons: AlertButton[];

const press = async (testID: string) => {
  await fireEvent.press(screen.getByTestId(testID));
};
const type = async (testID: string, text: string) => {
  await fireEvent.changeText(screen.getByTestId(testID), text);
};
const section = () => within(screen.getByTestId('goal'));
const goals = () => mockMoney.rows.savings_goals;
const loaded = () => waitFor(() => expect(screen.queryAllByTestId(/-loading$/)).toEqual([]));

async function openGoal() {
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

const pickDate = async (date: Date) => {
  await press('goal-date');
  await act(async () => mockPicker!.onValueChange(null, date));
};

beforeEach(() => {
  mockTable.reset();
  mockMoney.reset();
  mockIds = 0;
  mockPicker = null;
  buttons = [];
  jest.useFakeTimers({ now: NOW });
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
  back = [];
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
    back.push(handler);
    return { remove: () => void back.splice(back.indexOf(handler), 1) };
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

describe('the savings goal', () => {
  it('starts empty, with one gold button', async () => {
    await openGoal();
    expect(section().getByText('Koi goal nahi hai. Kisi cheez ke liye bachana ho to banao.')).toBeOnTheScreen();
    expect(glows()).toHaveLength(1);
  });

  it('is made with a name, a target and an optional date', async () => {
    await openGoal();
    await press('goal-new');
    expect(screen.getByTestId('goal-save')).toBeDisabled();
    await type('goal-name', '  Naya phone ');
    await type('goal-target', '30,000');
    await press('goal-save');

    await waitFor(() => expect(section().getByText('Naya phone')).toBeOnTheScreen());
    expect(section().getByText('₹0 jama, goal ₹30,000')).toBeOnTheScreen();
    expect(section().getByText('0% poora')).toBeOnTheScreen();
    expect(section().getByText('Tareekh lagao to har mahine ka hisaab dikhega.')).toBeOnTheScreen();
    expect(goals()).toEqual([
      { id: 'id-1', name: 'Naya phone', target: 30000, saved: 0, target_date: null, deleted_at: null },
    ]);
  });

  it('shows what to put aside each month when a date is set, never in the past', async () => {
    await openGoal();
    await press('goal-new');
    await type('goal-name', 'Trip');
    await type('goal-target', '4000');
    await press('goal-date');
    expect(mockPicker!.minimumDate).toEqual(new Date(2026, 11, 13));
    await act(async () => mockPicker!.onValueChange(null, new Date(2027, 2, 31)));
    await press('goal-save');

    await waitFor(() => expect(section().getByText('Trip')).toBeOnTheScreen());
    expect(section().getByText('Har mahine ₹1,000 bachao (4 mahine, 31 Mar 2027 tak).')).toBeOnTheScreen();
    expect(goals()[0].target_date).toBe('2027-03-31');
  });

  it('adds money to the progress', async () => {
    mockMoney.goal({ target: 1000, saved: 250 });
    await openGoal();
    await press('goal-add');
    expect(screen.getByTestId('goal-add-save')).toBeDisabled();
    await type('goal-add-amount', '500.50');
    expect(screen.getByText('Naya total: ₹750.50')).toBeOnTheScreen();
    await press('goal-add-save');

    await waitFor(() => expect(section().getByText('₹750.50 jama, goal ₹1,000')).toBeOnTheScreen());
    expect(section().getByText('75% poora')).toBeOnTheScreen();
    expect(screen.getByLabelText('Goal 75% poora')).toBeOnTheScreen();
  });

  it('adds it once when the reply is lost and it is tried again', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    mockMoney.goal({ target: 1000, saved: 250 });
    await openGoal();
    await press('goal-add');
    await type('goal-add-amount', '100');
    mockMoney.loseNextReply = true;
    await press('goal-add-save');
    await waitFor(() => expect(screen.getByTestId('goal-form-error')).toHaveTextContent(/Internet/));
    await press('goal-add-save');

    await waitFor(() => expect(screen.queryByTestId('goal-add-amount')).toBeNull());
    expect(goals()[0].saved).toBe(350);
  });

  it('is changed, including what has been saved so far', async () => {
    mockMoney.goal({ name: 'Phone', target: 1000, saved: 250, target_date: '2027-01-31' });
    await openGoal();
    await press('goal-edit');
    expect(screen.getByTestId('goal-name').props.value).toBe('Phone');
    expect(screen.getByTestId('goal-target').props.value).toBe('1000');
    await type('goal-saved', '0');
    await type('goal-target', '2000');
    await press('goal-date-clear');
    await press('goal-save');

    await waitFor(() => expect(section().getByText('₹0 jama, goal ₹2,000')).toBeOnTheScreen());
    expect(goals()[0]).toMatchObject({ target: 2000, saved: 0, target_date: null });
  });

  it('says when it is reached, and when its date has gone', async () => {
    mockMoney.goal({ target: 100, saved: 150 });
    await openGoal();
    expect(section().getByText('Goal poora ho gaya.')).toBeOnTheScreen();
    expect(section().getByText('100% poora')).toBeOnTheScreen();

    Object.assign(goals()[0], { saved: 10, target_date: '2026-12-01' });
    await act(async () => void (await client.invalidateQueries({ queryKey: ['savings_goals'] })));
    await waitFor(() => expect(section().getByText('Tareekh nikal gayi. Nayi tareekh lagao.')).toBeOnTheScreen());
  });

  it('is deleted softly, after asking, and another can then be made', async () => {
    mockMoney.goal();
    await openGoal();
    await press('goal-edit');
    await press('goal-remove');
    expect(mockMoney.writes).toEqual([]);
    await act(async () => buttons[1].onPress!());

    await waitFor(() => expect(screen.getByTestId('goal-new')).toBeOnTheScreen());
    expect(goals()[0].deleted_at).not.toBeNull();

    await press('goal-new');
    await type('goal-name', 'Bike');
    await type('goal-target', '500');
    await press('goal-save');
    await waitFor(() => expect(section().getByText('Bike')).toBeOnTheScreen());
    expect(goals()).toHaveLength(2);
  });

  it('closes its form with the back button', async () => {
    await openGoal();
    await press('goal-new');
    await act(async () => void back.at(-1)!({} as never));
    expect(screen.queryByTestId('goal-name')).toBeNull();
    expect(screen.getByTestId('goal-new')).toBeOnTheScreen();
  });

  it('says it could not load, with a retry, rather than "no goal"', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    mockMoney.error = DENIED_ERROR;
    await openGoal();

    expect(screen.queryByTestId('goal-new')).toBeNull();
    expect(screen.getByTestId('goal-error')).toHaveTextContent(/Goal load nahi hua/);
    mockMoney.error = null;
    await press('goal-retry');
    await waitFor(() => expect(screen.getByTestId('goal-new')).toBeOnTheScreen());
  });

  it('masks the figures when amounts are hidden', async () => {
    mockMoney.goal({ target: 1000, saved: 250, target_date: '2027-01-31' });
    await openGoal();
    await act(async () => setHideAmounts(true));

    expect(section().getByText('₹ •••• jama, goal ₹ ••••')).toBeOnTheScreen();
    expect(screen.queryByText(/₹\s?\d/)).toBeNull();
    expect(section().getByLabelText('amount hidden jama, goal amount hidden')).toBeOnTheScreen();
  });
});
