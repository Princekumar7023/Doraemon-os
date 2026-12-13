/** The Money screen as Prince uses it: an in-memory table and a fake AI. No network. */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import type { PropsWithChildren } from 'react';
import { Alert, BackHandler, type AlertButton } from 'react-native';

import { AiBadResponseError, AiOfflineError, AiQuotaError, AiUnavailableError } from '@/lib/ai';

import MoneyTab from '../app/(tabs)/money';
import { createFakeMoneyTables } from '../test-utils/fake-money-tables';
import { createFakeTransactionsTable } from '../test-utils/fake-transactions-table';
import { DENIED_ERROR } from '../test-utils/errors';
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

type PickerProps = {
  mode: 'date' | 'time';
  value: Date;
  onValueChange: (event: unknown, date: Date) => void;
};
let mockPicker: PickerProps | null = null;
jest.mock('@expo/ui/community/datetime-picker', () => ({
  __esModule: true,
  default: (props: PickerProps) => {
    const { useEffect } = require('react');
    mockPicker = props;
    useEffect(
      () => () => {
        mockPicker = null;
      },
      [],
    );
    return null;
  },
}));

// 00:30 IST on 1 December: still 30 November in UTC.
const NOW = new Date('2026-11-30T19:00:00Z');
const TODAY = '2026-12-01';

/** Answers like the real `callAi`: runs the app's validator over what the model sent. */
const aiReturns = (raw: unknown) =>
  mockCallAi.mockImplementation(async (_task, _input, validate) => {
    try {
      return validate(raw);
    } catch {
      throw new AiBadResponseError();
    }
  });

const THREE = {
  entries: [
    { kind: 'expense', amount: 120, category: 'Food', note: 'chai' },
    { kind: 'expense', amount: 450, category: 'Transport', note: 'auto' },
    { kind: 'expense', amount: 2000, category: 'Food', note: 'Zomato' },
  ],
};

let client: QueryClient;
let back: Parameters<typeof BackHandler.addEventListener>[1][];

const press = async (testID: string) => {
  await fireEvent.press(screen.getByTestId(testID));
};
const type = async (testID: string, text: string) => {
  await fireEvent.changeText(screen.getByTestId(testID), text);
};
const parse = async (text: string) => {
  await type('money-text', text);
  await press('money-parse');
};
const shows = (testID: string, text: string) =>
  expect(within(screen.getByTestId(testID)).getByText(text)).toBeOnTheScreen();
const value = (testID: string) => screen.getByTestId(testID).props.value;
const preview = () => screen.queryByTestId('confirm-entries');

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

beforeEach(() => {
  mockTable.reset();
  mockMoney.reset();
  mockCallAi.mockReset();
  mockPicker = null;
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

afterEach(() => {
  client.clear();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('totals and list', () => {
  it('starts empty, with zero totals', async () => {
    await renderScreen();
    expect(screen.getByText('Abhi koi entry nahi hai.')).toBeOnTheScreen();
    for (const total of ['total-today', 'total-spent', 'total-income', 'total-net']) {
      shows(total, '₹0');
    }
  });

  it('counts "today" and the month in IST, not UTC', async () => {
    mockTable.add({ occurred_on: '2026-12-01', amount: 1500, note: 'today' });
    mockTable.add({ occurred_on: '2026-12-01', kind: 'income', category: 'Salary', amount: 100000 });
    mockTable.add({ occurred_on: '2026-11-30', amount: 700, note: 'last month' });
    await renderScreen();

    shows('total-today', '₹1,500');
    shows('total-spent', '₹1,500');
    shows('total-income', '₹1,00,000');
    shows('total-net', '₹98,500');
    expect(screen.getByText('Today')).toBeOnTheScreen();
    expect(screen.getByText('+₹1,00,000')).toBeOnTheScreen();
    // Older entries are in their own month, under their own day.
    expect(screen.queryByText('last month')).toBeNull();
    await press('month-prev');
    expect(screen.getByText('last month')).toBeOnTheScreen();
    expect(screen.getByText('30 Nov')).toBeOnTheScreen();
    expect(within(screen.getByTestId('edit-tx-3')).getByText('-₹700')).toBeOnTheScreen();
    shows('total-spent', '₹700');
  });

  it('deletes only after confirming, and only softly', async () => {
    let buttons: AlertButton[] = [];
    jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, shown) => {
      buttons = shown ?? [];
    });
    mockTable.add({ occurred_on: TODAY, note: 'old entry' });
    await renderScreen();

    await press('delete-tx-1');
    expect(mockTable.writes()).toEqual([]);
    await act(async () => buttons[1].onPress!());

    await waitFor(() => expect(screen.queryByText('old entry')).toBeNull());
    expect(mockTable.rows[0].deleted_at).not.toBeNull();
    shows('total-today', '₹0');
  });

  it('can still add by hand when the list cannot load, and offers a retry', async () => {
    mockTable.add({ occurred_on: TODAY, note: 'saved before' });
    mockTable.error = { message: 'offline' };
    await renderScreen();

    expect(screen.getByText('Entries load nahi hui.')).toBeOnTheScreen();
    shows('total-today', '₹—');
    expect(screen.getByTestId('money-manual')).toBeOnTheScreen();

    mockTable.error = null;
    await press('money-retry');
    await waitFor(() => expect(screen.getByText('saved before')).toBeOnTheScreen());
  });
});

describe('adding by text', () => {
  it('does nothing for empty input', async () => {
    await renderScreen();
    await press('money-parse');
    await type('money-text', '   \n ');
    await press('money-parse');

    expect(screen.getByTestId('money-parse')).toBeDisabled();
    expect(mockCallAi).not.toHaveBeenCalled();
    expect(preview()).toBeNull();
  });

  it('previews what the AI proposes and saves nothing before Confirm', async () => {
    aiReturns(THREE);
    await renderScreen();
    await parse('  aaj 120 chai, 450 auto, 2000 Zomato ');

    await waitFor(() => expect(preview()).toBeOnTheScreen());
    expect(mockCallAi).toHaveBeenCalledWith(
      'parse_expenses',
      { text: 'aaj 120 chai, 450 auto, 2000 Zomato', today: TODAY },
      expect.any(Function),
    );
    expect(screen.getByText('AI suggestion. Check before saving.')).toBeOnTheScreen();
    expect([0, 1, 2].map((i) => value(`entry-amount-${i}`))).toEqual(['120', '450', '2000']);
    expect(screen.getByTestId('preview-total')).toHaveTextContent('Spend ₹2,570');
    expect(mockTable.writes()).toEqual([]);

    await press('confirm-entries');

    await waitFor(() => expect(screen.getByText('Zomato')).toBeOnTheScreen());
    expect(mockTable.rows).toHaveLength(3);
    expect(mockTable.rows.map((r) => [r.amount, r.source, r.occurred_on])).toEqual([
      [120, 'ai', TODAY],
      [450, 'ai', TODAY],
      [2000, 'ai', TODAY],
    ]);
    shows('total-today', '₹2,570');
    expect(value('money-text')).toBe('');
  });

  it('saves once when Confirm is tapped twice', async () => {
    aiReturns(THREE);
    await renderScreen();
    await parse('three things');
    await waitFor(() => expect(preview()).toBeOnTheScreen());

    const button = screen.getByTestId('confirm-entries');
    await act(async () => {
      void fireEvent.press(button);
      void fireEvent.press(button);
    });

    await waitFor(() => expect(preview()).toBeNull());
    expect(mockTable.writes()).toHaveLength(1);
    expect(mockTable.rows).toHaveLength(3);
  });

  it('keeps the preview when saving fails, and a retry does not duplicate', async () => {
    aiReturns(THREE);
    await renderScreen();
    await parse('three things');
    await waitFor(() => expect(preview()).toBeOnTheScreen());

    // The server saved the rows but the phone never heard back.
    mockTable.loseNextReply = true;
    await press('confirm-entries');
    await waitFor(() => expect(screen.getByTestId('save-error')).toBeOnTheScreen());
    expect(value('entry-amount-0')).toBe('120');

    await press('confirm-entries');
    await waitFor(() => expect(preview()).toBeNull());
    expect(mockTable.rows).toHaveLength(3);
  });

  it('does not blame the internet when the server refuses the entries', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    aiReturns(THREE);
    await renderScreen();
    await parse('three things');
    await waitFor(() => expect(preview()).toBeOnTheScreen());
    mockTable.error = DENIED_ERROR;
    await press('confirm-entries');

    await waitFor(() => expect(screen.getByTestId('save-error')).toHaveTextContent(/code 42501/));
    expect(screen.queryByText(/[Ii]nternet/)).toBeNull();
    expect(value('entry-amount-0')).toBe('120');
  });

  it('lets the preview be edited and entries removed', async () => {
    aiReturns(THREE);
    await renderScreen();
    await parse('three things');
    await waitFor(() => expect(preview()).toBeOnTheScreen());

    await press('entry-remove-1');
    await type('entry-amount-0', '1,250.50');
    await press('entry-category-Bills-0');
    await type('entry-note-0', 'electricity');
    await press('entry-kind-income-1');
    // Food is not an income category.
    expect(screen.getByTestId('entry-category-Other-1')).toBeSelected();
    await press('entry-category-Gift-1');
    await press('confirm-entries');

    await waitFor(() => expect(preview()).toBeNull());
    expect(mockTable.rows).toMatchObject([
      { kind: 'expense', amount: 1250.5, category: 'Bills', note: 'electricity' },
      { kind: 'income', amount: 2000, category: 'Gift', note: 'Zomato' },
    ]);
  });

  it.each(['', '0', '-5', 'abc', '99999999999'])(
    'refuses to save an amount edited to "%s"',
    async (amount) => {
      aiReturns(THREE);
      await renderScreen();
      await parse('three things');
      await waitFor(() => expect(preview()).toBeOnTheScreen());

      await type('entry-amount-1', amount);
      expect(screen.getByTestId('confirm-entries')).toBeDisabled();
      // A blank field needs no error message; anything else typed gets one.
      const message = screen.queryByText('Amount ₹0.01 se ₹1,00,00,000 ke beech likho.');
      expect(message === null).toBe(amount === '');
      await press('confirm-entries');
      expect(mockTable.writes()).toEqual([]);
    },
  );

  it('cannot confirm once every entry is removed', async () => {
    aiReturns({ entries: [THREE.entries[0]] });
    await renderScreen();
    await parse('chai');
    await waitFor(() => expect(preview()).toBeOnTheScreen());

    await press('entry-remove-0');

    expect(screen.getByTestId('confirm-entries')).toBeDisabled();
  });

  it('saves nothing on Cancel or back, and keeps the text', async () => {
    aiReturns(THREE);
    await renderScreen();

    await parse('three things');
    await waitFor(() => expect(preview()).toBeOnTheScreen());
    await press('cancel-entries');
    expect(preview()).toBeNull();
    expect(value('money-text')).toBe('three things');

    await press('money-parse');
    await waitFor(() => expect(preview()).toBeOnTheScreen());
    await act(async () => void back.at(-1)!({} as never));
    expect(preview()).toBeNull();
    expect(mockTable.writes()).toEqual([]);
  });

  it('rejects zero, negative and huge amounts from the AI, and says so', async () => {
    aiReturns({
      entries: [
        { kind: 'expense', amount: 0, category: 'Food' },
        { kind: 'expense', amount: -50, category: 'Food' },
        { kind: 'expense', amount: 1e12, category: 'Food' },
        { kind: 'expense', amount: 75, category: 'Snacks', note: 'samosa' },
      ],
    });
    await renderScreen();
    await parse('junk');
    await waitFor(() => expect(preview()).toBeOnTheScreen());

    expect(value('entry-amount-0')).toBe('75');
    expect(screen.queryByTestId('entry-amount-1')).toBeNull();
    expect(screen.getByTestId('entry-category-Other-0')).toBeSelected();
    expect(screen.getByText('3 entry use nahi ho payi. Zaroorat ho to haath se add karo.')).toBeOnTheScreen();
  });

  it('says when no entry was found', async () => {
    aiReturns({ entries: [] });
    await renderScreen();
    await parse('hello');

    await waitFor(() =>
      expect(screen.getByTestId('money-message')).toHaveTextContent(/Koi entry samajh nahi aayi/),
    );
    expect(preview()).toBeNull();
    expect(value('money-text')).toBe('hello');
  });

  it.each([null, {}, { entries: 'lots' }, 'text'])(
    'treats the malformed answer %p as a bad response',
    async (raw) => {
      aiReturns(raw);
      await renderScreen();
      await parse('chai 20');

      await waitFor(() =>
        expect(screen.getByText(new AiBadResponseError().message)).toBeOnTheScreen(),
      );
      expect(preview()).toBeNull();
      expect(mockTable.writes()).toEqual([]);
    },
  );

  it.each([
    ['offline', new AiOfflineError()],
    ['over quota', new AiQuotaError()],
    ['unavailable', new AiUnavailableError()],
  ])('shows the Hinglish message when AI is %s, and adding by hand works', async (_name, error) => {
    mockCallAi.mockRejectedValue(error);
    await renderScreen();
    await parse('chai 20');

    await waitFor(() => expect(screen.getByText(error.message)).toBeOnTheScreen());
    expect(value('money-text')).toBe('chai 20');

    await press('money-manual');
    expect(screen.queryByText('AI suggestion. Check before saving.')).toBeNull();
    expect(screen.getByTestId('confirm-entries')).toBeDisabled();
    await type('entry-amount-0', '20');
    await press('entry-category-Food-0');
    await type('entry-note-0', 'chai');
    await press('confirm-entries');

    await waitFor(() => expect(preview()).toBeNull());
    expect(mockTable.rows).toMatchObject([
      { kind: 'expense', amount: 20, category: 'Food', note: 'chai', occurred_on: TODAY, source: 'manual' },
    ]);
    shows('total-today', '₹20');
  });

  it('ignores an AI answer that arrives after switching to adding by hand', async () => {
    let answer: (value: unknown) => void = () => {};
    mockCallAi.mockImplementation(
      (_task, _input, validate) => new Promise((resolve) => (answer = () => resolve(validate(THREE)))),
    );
    await renderScreen();
    await parse('three things');
    expect(screen.getByTestId('money-parse')).toBeDisabled();

    await press('money-manual');
    await type('entry-amount-0', '5');
    await act(async () => answer(null));

    expect(value('entry-amount-0')).toBe('5');
    expect(screen.queryByTestId('entry-amount-1')).toBeNull();
  });
});

describe('adding by hand', () => {
  it('records income with a past date, never a future one', async () => {
    await renderScreen();
    await press('money-manual');
    await type('entry-amount-0', '50000');
    await press('entry-kind-income-0');
    await press('entry-category-Salary-0');

    await press('entry-date-0');
    await act(async () => mockPicker!.onValueChange({}, new Date(2027, 0, 5)));
    expect(screen.getByText('1 Dec 2026')).toBeOnTheScreen();

    await press('entry-date-0');
    await act(async () => mockPicker!.onValueChange({}, new Date(2026, 10, 28)));
    expect(screen.getByText('28 Nov 2026')).toBeOnTheScreen();
    await press('confirm-entries');

    await waitFor(() => expect(preview()).toBeNull());
    expect(mockTable.rows).toMatchObject([
      { kind: 'income', amount: 50000, category: 'Salary', occurred_on: '2026-11-28' },
    ]);
    expect(mockCallAi).not.toHaveBeenCalled();
    // Last month's income is listed but is not part of this month's total.
    shows('total-income', '₹0');
  });
});

describe('editing a saved entry', () => {
  const saved = () => waitFor(() => expect(preview()).toBeNull());
  const chai = () =>
    mockTable.add({
      occurred_on: '2026-11-28',
      amount: 120,
      category: 'Food',
      note: 'chai',
      source: 'ai',
    });
  /** The chai is in November; today is 1 December. */
  const openNovember = async () => {
    await renderScreen();
    await press('month-prev');
  };

  it('opens the entry filled in, as a saved entry and not a suggestion', async () => {
    chai();
    await openNovember();
    await press('edit-tx-1');

    expect(value('entry-amount-0')).toBe('120');
    expect(value('entry-note-0')).toBe('chai');
    expect(screen.getByTestId('entry-category-Food-0')).toBeSelected();
    expect(screen.getByTestId('entry-kind-expense-0')).toBeSelected();
    expect(screen.getByText('28 Nov 2026')).toBeOnTheScreen();
    expect(screen.getByTestId('confirm-entries')).toHaveTextContent('Save');
    expect(screen.queryByText('AI suggestion. Check before saving.')).toBeNull();
    expect(screen.queryByTestId('entry-remove-0')).toBeNull();
  });

  it('updates the same row: kind, amount, category, note and date', async () => {
    chai();
    await openNovember();
    await press('edit-tx-1');

    await press('entry-kind-income-0');
    await press('entry-category-Gift-0');
    await type('entry-amount-0', '1,250.50');
    await type('entry-note-0', '  shagun ');
    await press('entry-date-0');
    await act(async () => mockPicker!.onValueChange({}, new Date(2026, 11, 1)));
    await press('confirm-entries');

    await saved();
    expect(mockTable.rows).toEqual([
      expect.objectContaining({
        id: 'tx-1',
        kind: 'income',
        amount: 1250.5,
        category: 'Gift',
        note: 'shagun',
        occurred_on: TODAY,
        // Where it first came from does not change.
        source: 'ai',
        deleted_at: null,
      }),
    ]);
    expect(mockTable.writes().map((call) => call.op)).toEqual(['update']);
    // It moved to December with its new date.
    await press('month-next');
    expect(screen.getByText('+₹1,250.50')).toBeOnTheScreen();
    // The summary is in whole rupees.
    shows('total-income', '₹1,251');
  });

  it.each(['', '0', '-5', 'abc', '99999999999'])('refuses the amount "%s"', async (amount) => {
    chai();
    await openNovember();
    await press('edit-tx-1');
    await type('entry-amount-0', amount);

    expect(screen.getByTestId('confirm-entries')).toBeDisabled();
    await press('confirm-entries');
    expect(mockTable.writes()).toEqual([]);
  });

  it('writes nothing when nothing changed, or on Cancel and back', async () => {
    chai();
    await openNovember();
    await type('money-text', 'half typed');

    await press('edit-tx-1');
    await press('confirm-entries');
    await saved();

    await press('edit-tx-1');
    await type('entry-amount-0', '5');
    await press('cancel-entries');

    await press('edit-tx-1');
    await type('entry-amount-0', '5');
    await act(async () => void back.at(-1)!({} as never));

    await saved();
    expect(mockTable.writes()).toEqual([]);
    expect(value('money-text')).toBe('half typed');
  });

  it('saves once on a double tap', async () => {
    chai();
    await openNovember();
    await press('edit-tx-1');
    await type('entry-amount-0', '130');

    const button = screen.getByTestId('confirm-entries');
    await act(async () => {
      void fireEvent.press(button);
      void fireEvent.press(button);
    });

    await saved();
    expect(mockTable.writes()).toHaveLength(1);
  });

  it('keeps what was typed and says why when saving fails', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    chai();
    await openNovember();
    await press('edit-tx-1');
    await type('entry-amount-0', '130');
    mockTable.error = DENIED_ERROR;
    await press('confirm-entries');

    await waitFor(() => expect(screen.getByTestId('save-error')).toHaveTextContent(/code 42501/));
    expect(value('entry-amount-0')).toBe('130');
    expect(mockTable.rows[0].amount).toBe(120);

    mockTable.error = null;
    await press('confirm-entries');
    await saved();
    expect(mockTable.rows[0].amount).toBe(130);
  });

  it('does not bring back an entry that was deleted meanwhile', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    const row = chai();
    await openNovember();
    await press('edit-tx-1');
    await type('entry-amount-0', '130');
    row.deleted_at = NOW.toISOString();
    await press('confirm-entries');

    await waitFor(() => expect(screen.getByTestId('save-error')).toBeOnTheScreen());
    expect(mockTable.rows).toHaveLength(1);
    expect(row).toMatchObject({ amount: 120, deleted_at: NOW.toISOString() });
  });
});

it('glows only on the one main button showing', async () => {
  await renderScreen();
  // Add waits for text.
  expect(glows()).toHaveLength(0);
  await type('money-text', 'aaj 120 chai');
  expect(glows()).toHaveLength(1);
  await press('money-manual');
  await type('entry-amount-0', '10');
  expect(glows()).toHaveLength(1);
});
