/** Money validators, totals and data hooks, against an in-memory table. */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { createElement, type PropsWithChildren } from 'react';

import { groupByDay, monthTotals } from '@/features/money/logic';
import { useAddTransactions, useDeleteTransaction, useTransactions } from '@/features/money/queries';
import { parseAmount, validateParsedEntries } from '@/features/money/validators';

import { createFakeTransactionsTable } from '../test-utils/fake-transactions-table';

const mockTable = createFakeTransactionsTable();
jest.mock('@/lib/supabase', () => ({
  supabase: { from: (name: string) => mockTable.from(name) },
}));

const TODAY = '2026-12-12';
const entry = (fields: Record<string, unknown> = {}) => ({
  kind: 'expense',
  amount: 120,
  category: 'Food',
  note: 'chai',
  date: TODAY,
  ...fields,
});
const validate = (fields: Record<string, unknown>) => validateParsedEntries([entry(fields)], TODAY);

describe('validateParsedEntries', () => {
  it('keeps a good entry as it is', () => {
    expect(validateParsedEntries([entry()], TODAY)).toEqual([entry()]);
  });

  it('accepts an entry with no note, date or category at all, not merely undefined ones', () => {
    expect(validateParsedEntries([{ kind: 'expense', amount: 120 }], TODAY)).toEqual([
      { kind: 'expense', amount: 120, category: 'Other', note: '', date: TODAY },
    ]);
  });

  it.each([-5, 0, 0.001, 1e12, 10_000_000.01, Number.NaN, Infinity, 'abc', '120', null, undefined])(
    'drops an entry with amount %p',
    (amount) => {
      expect(validate({ amount })).toEqual([]);
    },
  );

  it('accepts the largest allowed amount and rounds to paise', () => {
    expect(validate({ amount: 10_000_000 })[0].amount).toBe(10_000_000);
    expect(validate({ amount: 99.999 })[0].amount).toBe(100);
    expect(validate({ amount: 0.01 })[0].amount).toBe(0.01);
  });

  it.each([
    ['expense', 'Chai', 'Other'],
    ['expense', 'Salary', 'Other'],
    ['income', 'Food', 'Other'],
    ['income', 'salary', 'Salary'],
    ['expense', ' food ', 'Food'],
    ['expense', 42, 'Other'],
    ['expense', undefined, 'Other'],
  ])('reads %s category %p as %s', (kind, category, expected) => {
    expect(validate({ kind, category })[0].category).toBe(expected);
  });

  it('keeps income and expense apart and drops any other kind', () => {
    const entries = validateParsedEntries(
      [
        entry({ kind: 'income', amount: 50000, category: 'Salary' }),
        entry(),
        entry({ kind: 'transfer' }),
        entry({ kind: undefined }),
      ],
      TODAY,
    );
    expect(entries.map((e) => e.kind)).toEqual(['income', 'expense']);
  });

  it.each([undefined, null, '', 'kal', '12-12-2026', '2026-02-30', '1970-01-01', 20261212])(
    'uses today when the date is %p',
    (date) => {
      expect(validate({ date })[0].date).toBe(TODAY);
    },
  );

  it('moves a future date to today and keeps a past one', () => {
    expect(validate({ date: '2026-12-13' })[0].date).toBe(TODAY);
    expect(validate({ date: '2027-01-01' })[0].date).toBe(TODAY);
    expect(validate({ date: '2026-11-30' })[0].date).toBe('2026-11-30');
  });

  it('cuts the note to 200 characters without splitting an emoji', () => {
    expect(validate({ note: 'a'.repeat(500) })[0].note).toBe('a'.repeat(200));
    expect(validate({ note: `${'a'.repeat(199)}🍕🍕` })[0].note).toBe(`${'a'.repeat(199)}🍕`);
  });

  it('cleans up a missing or odd note', () => {
    expect(validate({ note: undefined })[0].note).toBe('');
    expect(validate({ note: { a: 1 } })[0].note).toBe('');
    expect(validate({ note: '  auto\u0000 ' })[0].note).toBe('auto');
  });

  it('keeps at most 20 entries, counting only valid ones', () => {
    const many = Array.from({ length: 25 }, (_, i) => entry({ amount: i + 1 }));
    const result = validateParsedEntries([entry({ amount: -1 }), ...many], TODAY);
    expect(result).toHaveLength(20);
    expect(result[0].amount).toBe(1);
  });

  it.each([null, undefined, 'entries', 42, {}])('returns nothing for %p', (raw) => {
    expect(validateParsedEntries(raw, TODAY)).toEqual([]);
  });

  it('skips items that are not objects', () => {
    expect(validateParsedEntries([null, 'x', 5, [], entry()], TODAY)).toEqual([entry()]);
  });
});

describe('parseAmount', () => {
  it.each([
    ['120', 120],
    [' 1,200 ', 1200],
    ['12.5', 12.5],
    ['.50', 0.5],
    ['10000000', 10_000_000],
  ])('reads "%s"', (text, amount) => {
    expect(parseAmount(text)).toBe(amount);
  });

  it.each(['', ' ', '0', '0.00', '-5', 'abc', '1e5', '12.345', '10000001', '1.2.3', '.'])(
    'refuses "%s"',
    (text) => {
      expect(parseAmount(text)).toBeNull();
    },
  );
});

describe('monthTotals', () => {
  const rows = [
    { kind: 'expense' as const, amount: 0.1, occurred_on: '2026-12-01' },
    { kind: 'expense' as const, amount: 0.2, occurred_on: '2026-12-31' },
    { kind: 'income' as const, amount: 1000, occurred_on: '2026-12-15' },
    { kind: 'expense' as const, amount: 999, occurred_on: '2026-11-30' },
    { kind: 'income' as const, amount: 999, occurred_on: '2027-01-01' },
    { kind: 'expense' as const, amount: 999, occurred_on: '2025-12-12' },
  ];

  it('sums only the rows of that month, to the paisa', () => {
    expect(monthTotals(rows, '2026-12')).toEqual({ expense: 0.3, income: 1000, net: 999.7 });
  });

  it('is all zero for a month without rows', () => {
    expect(monthTotals(rows, '2026-10')).toEqual({ expense: 0, income: 0, net: 0 });
  });
});

describe('groupByDay', () => {
  it('groups by date, newest first, with day totals', () => {
    const rows = [
      { id: 'a', kind: 'expense' as const, amount: 10, occurred_on: '2026-12-11' },
      { id: 'b', kind: 'expense' as const, amount: 20, occurred_on: '2026-12-12' },
      { id: 'c', kind: 'income' as const, amount: 500, occurred_on: '2026-12-11' },
    ];
    expect(groupByDay(rows)).toEqual([
      { day: '2026-12-12', expense: 20, income: 0, data: [rows[1]] },
      { day: '2026-12-11', expense: 10, income: 500, data: [rows[0], rows[2]] },
    ]);
  });
});

describe('money hooks', () => {
  let client: QueryClient;
  const wrapper = ({ children }: PropsWithChildren) =>
    createElement(QueryClientProvider, { client }, children);

  const setup = async () => {
    const hooks = await renderHook(
      () => ({ list: useTransactions(), add: useAddTransactions(), remove: useDeleteTransaction() }),
      { wrapper },
    );
    await waitFor(() => expect(hooks.result.current.list.isPending).toBe(false));
    return hooks;
  };

  const ID = '11111111-1111-4111-8111-111111111111';
  const newEntry = {
    id: ID,
    kind: 'expense' as const,
    amount: 120,
    category: 'Food',
    note: 'chai',
    date: TODAY,
  };

  beforeEach(() => {
    mockTable.reset();
    client = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } },
    });
  });

  afterEach(() => client.clear());

  it('useTransactions leaves out soft-deleted rows', async () => {
    mockTable.add({ occurred_on: TODAY, note: 'keep' });
    mockTable.add({ occurred_on: TODAY, note: 'gone', deleted_at: '2026-12-01T00:00:00Z' });
    const { result } = await setup();
    expect(result.current.list.data?.map((row) => row.note)).toEqual(['keep']);
  });

  it('useAddTransactions saves all entries in one request, leaving user_id to the database', async () => {
    const { result } = await setup();

    await act(async () => {
      await result.current.add.mutateAsync({ entries: [newEntry], source: 'ai' });
    });

    expect(mockTable.writes()).toHaveLength(1);
    const [row] = mockTable.writes()[0].payload as Record<string, unknown>[];
    expect(row).toEqual({
      id: ID,
      kind: 'expense',
      amount: 120,
      category: 'Food',
      note: 'chai',
      occurred_on: TODAY,
      source: 'ai',
      account_id: null,
      tags: [],
      splits: null,
    });
    await waitFor(() => expect(result.current.list.data).toHaveLength(1));
  });

  it('saving the same entries again does not duplicate them', async () => {
    const { result } = await setup();
    for (let i = 0; i < 2; i++) {
      await act(async () => {
        await result.current.add.mutateAsync({ entries: [newEntry], source: 'manual' });
      });
    }
    expect(mockTable.rows).toHaveLength(1);
    await waitFor(() => expect(result.current.list.data).toHaveLength(1));
  });

  it('useDeleteTransaction only sets deleted_at', async () => {
    mockTable.add({ occurred_on: TODAY });
    const { result } = await setup();

    await act(async () => {
      await result.current.remove.mutateAsync(result.current.list.data![0]);
    });

    expect(mockTable.rows).toHaveLength(1);
    expect(mockTable.rows[0].deleted_at).not.toBeNull();
    await waitFor(() => expect(result.current.list.data).toEqual([]));
  });

  it('useDeleteTransaction brings the row back when saving fails', async () => {
    mockTable.add({ occurred_on: TODAY });
    const { result } = await setup();
    mockTable.error = { message: 'offline' };

    await act(async () => {
      result.current.remove.mutate(result.current.list.data![0]);
    });

    await waitFor(() => expect(result.current.remove.isError).toBe(true));
    expect(result.current.list.data).toHaveLength(1);
  });
});
