import { balances, parseOpening, type Account } from '@/features/accounts/logic';
import { categorySpend, dueAlerts } from '@/features/budgets/logic';
import { mainCategory, partsOf, readSplits, remaining, toSplits } from '@/features/money/split';
import { addTags, pastTags, suggestTags, tagTotal } from '@/features/money/tags';

const account = (id: string, extra: Partial<Account> = {}): Account => ({
  id,
  name: id,
  kind: 'bank',
  opening_balance: 0,
  is_default: false,
  ...extra,
});

describe('balances', () => {
  const accounts = [
    account('cash', { kind: 'cash', is_default: true, opening_balance: 100 }),
    account('sbi', { opening_balance: 1000 }),
  ];
  const row = (kind: 'expense' | 'income', amount: number, account_id?: string | null) => ({
    kind,
    amount,
    account_id,
  });

  it('is opening + income - expenses, with rows of no account under the default', () => {
    const result = balances(accounts, [
      row('expense', 0.1),
      row('expense', 0.2, null),
      row('income', 500, 'sbi'),
      row('expense', 200, 'sbi'),
    ]);
    expect(result.list.map((one) => one.balance)).toEqual([99.7, 1300]);
    expect(result.total).toBe(1399.7);
  });

  it('counts the rows of a removed account under the default', () => {
    expect(balances(accounts, [row('expense', 40, 'gone')]).list[0].balance).toBe(60);
  });

  it('reads a typed opening balance, empty and negative ones too', () => {
    expect(parseOpening('')).toBe(0);
    expect(parseOpening('1,200.50')).toBe(1200.5);
    expect(parseOpening('-500')).toBe(-500);
    expect(parseOpening('5-00')).toBeNull();
    expect(parseOpening('abc')).toBeNull();
    expect(parseOpening('99999999999')).toBeNull();
  });
});

describe('split', () => {
  const parts = (a: string, b: string) => [
    { category: 'Food', amount: a },
    { category: 'Health', amount: b },
  ];

  it('shows what is left, to the paisa', () => {
    expect(remaining(100.3, parts('100.10', ''))).toBe(0.2);
    expect(remaining(100, parts('60', '50'))).toBe(-10);
  });

  it('saves only parts that add up exactly', () => {
    expect(toSplits(0.3, 'expense', parts('0.1', '0.2'))).toEqual([
      { category: 'Food', amount: 0.1 },
      { category: 'Health', amount: 0.2 },
    ]);
    expect(toSplits(100, 'expense', parts('60', '39.99'))).toBeNull();
    expect(toSplits(100, 'expense', parts('100', ''))).toBeNull();
    expect(toSplits(100, 'expense', [{ category: 'Food', amount: '100' }])).toBeNull();
    expect(toSplits(100, 'income', parts('50', '50'))).toBeNull();
    const six = Array.from({ length: 6 }, () => ({ category: 'Food', amount: '1' }));
    expect(toSplits(6, 'expense', six)).toBeNull();
  });

  it('files the entry under its biggest part', () => {
    expect(mainCategory([{ category: 'Food', amount: 10 }, { category: 'Rent', amount: 90 }])).toBe('Rent');
    expect(mainCategory([{ category: 'Food', amount: 50 }, { category: 'Rent', amount: 50 }])).toBe('Food');
  });

  it('ignores a stored value that is not a split', () => {
    expect(readSplits(null)).toBeNull();
    expect(readSplits([{ category: 'Food', amount: 1 }])).toBeNull();
    expect(readSplits([{ category: 'Food', amount: '1' }, { category: 'Rent', amount: 1 }])).toBeNull();
  });

  it('counts each part under its own category, and in its budget', () => {
    const row = {
      kind: 'expense' as const,
      amount: 1000,
      category: 'Food',
      occurred_on: '2026-12-05',
      splits: [
        { category: 'Food', amount: 700 },
        { category: 'Health', amount: 300 },
      ],
    };
    expect(partsOf(row)).toHaveLength(2);
    expect(categorySpend([row], '2026-12')).toEqual([
      { category: 'Food', amount: 700 },
      { category: 'Health', amount: 300 },
    ]);
    const alerts = dueAlerts(
      [
        { category: 'Health', monthly_limit: 300 },
        { category: 'Food', monthly_limit: 1000 },
        { category: 'Overall', monthly_limit: 1000 },
      ],
      [row],
      '2026-12',
      [],
    );
    expect(alerts.map((a) => `${a.category}:${a.status}`)).toEqual(['Health:over', 'Overall:over']);
  });
});

describe('tags', () => {
  it('lower-cases, drops the hash, never repeats and stops at five', () => {
    expect(addTags([], '#Trip, office')).toEqual(['trip', 'office']);
    expect(addTags(['trip'], 'TRIP #trip')).toEqual(['trip']);
    expect(addTags(['a', 'b', 'c', 'd'], 'e f g')).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(addTags([], '  #  ')).toEqual([]);
    expect(Array.from(addTags([], 'x'.repeat(50))[0])).toHaveLength(30);
  });

  it('suggests past tags, the most used first', () => {
    const past = pastTags([{ tags: ['office'] }, { tags: ['trip'] }, { tags: ['trip', 'goa'] }, {}]);
    expect(past).toEqual(['trip', 'goa', 'office']);
    expect(suggestTags(past, ['trip'], '#O')).toEqual(['goa', 'office']);
  });

  it('adds up one tag', () => {
    const rows = [
      { tags: ['trip'], kind: 'expense' as const, amount: 100.1 },
      { tags: ['trip'], kind: 'expense' as const, amount: 0.2 },
      { tags: [], kind: 'expense' as const, amount: 5 },
      { tags: ['trip'], kind: 'income' as const, amount: 50 },
    ];
    expect(tagTotal(rows, 'trip')).toEqual({ count: 3, expense: 100.3, income: 50, net: -50.3 });
  });
});
