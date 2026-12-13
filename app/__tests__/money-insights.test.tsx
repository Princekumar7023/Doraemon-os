/** The top of the Money screen: month, spend ring, hide amounts, categories and trends. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import type { PropsWithChildren } from 'react';
import { Alert, processColor } from 'react-native';

import { setHideAmounts } from '@/lib/privacy';
import { color } from '@/theme/theme';

import MoneyTab from '../app/(tabs)/money';
import { DENIED_ERROR, NETWORK_ERROR } from '../test-utils/errors';
import { createFakeMoneyTables } from '../test-utils/fake-money-tables';
import { createFakeTransactionsTable } from '../test-utils/fake-transactions-table';

const mockTable = createFakeTransactionsTable();
const mockMoney = createFakeMoneyTables();
jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: (name: string) => (name === 'transactions' ? mockTable.from(name) : mockMoney.from(name)),
  },
}));
jest.mock('@expo/ui/community/datetime-picker', () => ({ __esModule: true, default: () => null }));

jest.setTimeout(30_000);

// 00:30 IST on 1 December: still 30 November in UTC.
const NOW = new Date('2026-11-30T19:00:00Z');

let client: QueryClient;

const press = async (testID: string) => {
  await fireEvent.press(screen.getByTestId(testID));
};
const within_ = (testID: string) => within(screen.getByTestId(testID));
const shows = (testID: string, text: string | RegExp) =>
  expect(within_(testID).getByText(text)).toBeOnTheScreen();
const label = (testID: string) => screen.getByTestId(testID).props.accessibilityLabel;
const month = () => screen.getByTestId('month-label').props.children;
/** The colour a ring is drawn in. */
const ring = (testID: string) =>
  screen.getByTestId(`${testID}-arc`, { includeHiddenElements: true }).props.stroke.payload;

async function renderScreen() {
  await renderRouter(
    { index: MoneyTab },
    {
      wrapper: ({ children }: PropsWithChildren) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    },
  );
  await waitFor(() => expect(screen.getByTestId('month-label')).toBeOnTheScreen());
  await waitFor(() => expect(screen.queryAllByTestId(/-loading$/)).toEqual([]));
}

beforeEach(() => {
  mockTable.reset();
  mockMoney.reset();
  jest.useFakeTimers({ now: NOW });
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
});

afterEach(async () => {
  await act(async () => setHideAmounts(false));
  await AsyncStorage.clear();
  client.clear();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

const spend = (occurred_on: string, amount: number, category = 'Food', note = '') =>
  mockTable.add({ occurred_on, amount, category, note });
const income = (occurred_on: string, amount: number) =>
  mockTable.add({ occurred_on, amount, kind: 'income', category: 'Salary' });

describe('the month switcher', () => {
  it("opens on India's month and cannot go past it", async () => {
    await renderScreen();
    expect(month()).toBe('December 2026');
    expect(screen.getByTestId('month-next')).toBeDisabled();
    expect(label('month-prev')).toBe('Pichhla mahina');
    expect(label('month-next')).toBe('Agla mahina');
  });

  it('moves everything below to the chosen month, across the year', async () => {
    spend('2026-12-01', 100, 'Food', 'december chai');
    spend('2026-11-30', 700, 'Rent', 'november rent');
    income('2026-11-01', 5000);
    await renderScreen();
    shows('total-spent', '₹100');
    expect(screen.queryByText('november rent')).toBeNull();

    await press('month-prev');
    expect(month()).toBe('November 2026');
    shows('total-spent', '₹700');
    shows('total-income', '₹5,000');
    expect(screen.getByText('november rent')).toBeOnTheScreen();
    expect(screen.queryByText('december chai')).toBeNull();
    // Today's figure belongs to the current month only.
    expect(screen.queryByTestId('total-today')).toBeNull();

    for (let i = 0; i < 11; i += 1) await press('month-prev');
    expect(month()).toBe('December 2025');
    expect(screen.getByText('Is mahine koi entry nahi thi.')).toBeOnTheScreen();

    for (let i = 0; i < 12; i += 1) await press('month-next');
    expect(month()).toBe('December 2026');
    expect(screen.getByTestId('month-next')).toBeDisabled();
  });
});

describe('the spend ring', () => {
  it('shows spent, the budget share, income, budget and what is safe each day', async () => {
    spend('2026-12-01', 2500.4);
    income('2026-12-01', 50000);
    mockMoney.budget('Overall', 10000);
    await renderScreen();

    shows('total-spent', '₹2,500');
    shows('spend-ring', '25% of budget used');
    shows('total-income', '₹50,000');
    shows('figure-budget', '₹10,000');
    // 7,499.60 left over 31 days, rounded down.
    shows('figure-safe', '₹241');
    expect(label('spend-ring')).toBe('Is mahine ₹2,500 kharch, budget ka 25% use hua');
  });

  it('asks for a budget when there is none', async () => {
    spend('2026-12-01', 50);
    mockMoney.budget('Food', 100);
    await renderScreen();

    shows('figure-safe', 'Budget set karo');
    shows('figure-budget', 'Set nahi');
    expect(screen.queryByText(/of budget used/)).toBeNull();
  });

  it('says "over" in words past the budget, and that it is used up', async () => {
    spend('2026-12-01', 1500);
    mockMoney.budget('Overall', 1000);
    await renderScreen();

    shows('spend-ring', '150% of budget used');
    shows('figure-safe', 'Budget poora');
    expect(screen.getByTestId('over-budget')).toHaveTextContent('Budget se ₹500 over');
    expect(label('spend-ring')).toContain('over budget');
    expect(screen.getByTestId('over-budget')).toHaveStyle({ color: color.danger });
    expect(ring('spend-ring')).toBe(processColor(color.danger));
  });

  it('measures a past month against the budget and says it is over with', async () => {
    spend('2026-11-10', 400);
    mockMoney.budget('Overall', 1000);
    await renderScreen();
    await press('month-prev');

    shows('spend-ring', '40% of budget used');
    shows('figure-safe', 'Mahina khatam');
    expect(screen.getByText('Purana mahina bhi aaj ke budget se naapa gaya hai.')).toBeOnTheScreen();
  });

  it('ignores a removed budget', async () => {
    mockMoney.budget('Overall', 1000, { deleted_at: '2026-11-01T00:00:00Z' });
    await renderScreen();
    shows('figure-safe', 'Budget set karo');
  });

  it('keeps the spending when budgets cannot load, and retries them', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    spend('2026-12-01', 90);
    mockMoney.error = DENIED_ERROR;
    await renderScreen();

    shows('total-spent', '₹90');
    shows('figure-safe', '—');
    expect(screen.getByTestId('budget-error')).toHaveTextContent(/Budget load nahi hua/);

    mockMoney.error = null;
    mockMoney.budget('Overall', 100);
    await press('budget-retry');
    await waitFor(() => expect(screen.queryByTestId('budget-error')).toBeNull());
    shows('spend-ring', '90% of budget used');
  });

  it('says it is offline when the budgets get no answer', async () => {
    mockMoney.error = NETWORK_ERROR;
    await renderScreen();
    expect(screen.getByTestId('budget-error')).toHaveTextContent(/Net nahi hai/);
  });
});

describe('the Categories tab', () => {
  it('lists every slice in words, with percentages that add up to 100', async () => {
    spend('2026-12-01', 1, 'Food');
    spend('2026-12-01', 1, 'Rent');
    spend('2026-12-01', 1, 'Bills');
    spend('2026-11-01', 999, 'Health');
    await renderScreen();
    await press('tab-categories');

    expect(screen.getByTestId('donut')).toBeOnTheScreen();
    const legend = screen.getAllByTestId(/^legend-/);
    expect(legend).toHaveLength(3);
    const percents = legend.map((row) => Number(/(\d+)%/.exec(row.props.accessibilityLabel)![1]));
    expect(percents.reduce((a, b) => a + b, 0)).toBe(100);
    expect(label('legend-Bills')).toBe('Bills, 34%, ₹1');
    expect(screen.queryByTestId('legend-Health')).toBeNull();
  });

  it('has a row for every category with its budget, percent, warning and "over"', async () => {
    spend('2026-12-01', 850, 'Food');
    spend('2026-12-01', 1200, 'Rent');
    spend('2026-12-01', 10, 'Health');
    mockMoney.budget('Food', 1000);
    mockMoney.budget('Rent', 1000);
    mockMoney.budget('Health', 1000);
    mockMoney.budget('Bills', 1000);
    await renderScreen();
    await press('tab-categories');

    expect(screen.getAllByTestId(/^category-row-/)).toHaveLength(10);
    shows('category-row-Food', '₹850 / ₹1,000');
    shows('category-row-Food', '85% used · Warning');
    shows('category-row-Rent', '120% used · over');
    shows('category-row-Health', '1% used');
    shows('category-row-Bills', '0% used');
    shows('category-row-Transport', 'Budget set nahi');
    // Only over budget is red: a warning stays as it was, and so does its ring.
    expect(within_('category-row-Rent').getByText('120% used · over')).toHaveStyle({ color: color.danger });
    expect(ring('category-ring-Rent')).toBe(processColor(color.danger));
    expect(within_('category-row-Food').getByText('85% used · Warning')).toHaveStyle({ color: color.text });
    expect(ring('category-ring-Food')).not.toBe(processColor(color.danger));
    expect(label('category-row-Food')).toBe('Food: ₹850 kharch, budget ₹1,000, 85% used, Warning');
    expect(label('category-row-Transport')).toBe('Transport: ₹0 kharch, budget set nahi');
  });

  it('says exactly 100% is used up, not over', async () => {
    spend('2026-12-01', 500, 'Food');
    mockMoney.budget('Food', 500);
    await renderScreen();
    await press('tab-categories');
    shows('category-row-Food', '100% used · Budget poora');
  });

  it('has an empty state for a month with no spending', async () => {
    await renderScreen();
    await press('tab-categories');
    expect(screen.getByText('Is mahine abhi koi kharch nahi.')).toBeOnTheScreen();
    expect(screen.queryByTestId('donut')).toBeNull();
    expect(screen.getAllByTestId(/^category-row-/)).toHaveLength(10);
  });

  it('offers a retry when entries cannot load', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    mockTable.error = DENIED_ERROR;
    await renderScreen();
    await press('tab-categories');
    expect(screen.getByText('Entries load nahi hui.')).toBeOnTheScreen();
  });
});

describe('the Trends tab', () => {
  it('shows six months with the chosen one marked, and the average', async () => {
    spend('2026-09-05', 300);
    spend('2026-12-01', 100);
    await renderScreen();
    await press('tab-trends');

    expect(screen.getAllByTestId(/^trend-bar-/)).toHaveLength(6);
    expect(label('trend-bar-2026-07')).toBe('July 2026: ₹0');
    expect(label('trend-bar-2026-09')).toBe('September 2026: ₹300');
    expect(label('trend-bar-2026-12')).toBe('December 2026, chuna hua: ₹100');
    expect(screen.getByTestId('trend-average')).toHaveTextContent('Average ₹100 / mahina (4 mahine)');
    expect(screen.getByTestId('trend-selected')).toHaveTextContent('December 2026: ₹100');

    await press('month-prev');
    await press('month-prev');
    await press('month-prev');
    expect(label('trend-bar-2026-09')).toBe('September 2026, chuna hua: ₹300');
    expect(label('trend-bar-2026-12')).toBe('December 2026: ₹100');
  });

  it('has an empty state with no spending in six months', async () => {
    await renderScreen();
    await press('tab-trends');
    expect(screen.getByText('Pichhle 6 mahine mein koi kharch nahi.')).toBeOnTheScreen();
    expect(screen.queryByTestId('trend-average')).toBeNull();
  });
});

describe('hiding amounts', () => {
  beforeEach(() => {
    spend('2026-12-01', 1234, 'Food', 'chai');
    income('2026-12-01', 5000);
    mockMoney.budget('Overall', 10000);
    mockMoney.budget('Food', 2000);
  });

  const nothingShows = () => {
    expect(screen.queryByText(/₹\s?\d/)).toBeNull();
    expect(screen.queryByLabelText(/₹/)).toBeNull();
  };

  it('masks every figure on every tab, says "amount hidden", and remembers', async () => {
    await renderScreen();
    expect(label('toggle-hide')).toBe('Amount chhupao');
    await press('toggle-hide');

    nothingShows();
    shows('total-spent', '₹ ••••');
    shows('total-income', '₹ ••••');
    shows('figure-budget', '₹ ••••');
    shows('figure-safe', '₹ ••••');
    shows('total-today', '₹ ••••');
    shows('total-net', '₹ ••••');
    // Percentages are not amounts.
    shows('spend-ring', '12% of budget used');
    expect(label('spend-ring')).toBe('Is mahine amount hidden kharch, budget ka 12% use hua');
    expect(screen.getByLabelText('-amount hidden')).toBeOnTheScreen();

    await press('tab-categories');
    nothingShows();
    expect(label('legend-Food')).toBe('Food, 100%, amount hidden');
    expect(label('category-row-Food')).toBe('Food: amount hidden kharch, budget amount hidden, 61% used');
    shows('category-row-Food', '₹ •••• / ₹ ••••');

    await press('tab-trends');
    nothingShows();
    expect(label('trend-bar-2026-12')).toBe('December 2026, chuna hua: amount hidden');
    expect(screen.getByTestId('trend-average')).toHaveTextContent('Average ₹ •••• / mahina (1 mahina)');

    expect(await AsyncStorage.getItem('hide-amounts')).toBe('1');
    expect(label('toggle-hide')).toBe('Amount dikhao');
    await press('toggle-hide');
    shows('total-spent', '₹1,234');
  });

  it('masks the delete question and the preview total, but not the field being typed', async () => {
    let message = '';
    jest.spyOn(Alert, 'alert').mockImplementation((_title, text) => {
      message = text ?? '';
    });
    await renderScreen();
    await press('toggle-hide');

    await press('delete-tx-1');
    expect(message).toBe('chai · ₹ ••••');

    await press('edit-tx-1');
    expect(screen.getByTestId('entry-amount-0').props.value).toBe('1234');
    await press('cancel-entries');

    await press('money-manual');
    await fireEvent.changeText(screen.getByTestId('entry-amount-0'), '50');
    expect(screen.getByTestId('preview-total')).toHaveTextContent('Spend ₹ ••••');
  });
});

describe('with reduce-motion (as under test)', () => {
  it('draws the donut with nothing over it', async () => {
    spend('2026-12-01', 10);
    await renderScreen();
    await press('tab-categories');
    expect(screen.getByTestId('slice-Food', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByTestId('donut-cover', { includeHiddenElements: true })).toBeNull();
  });
});
