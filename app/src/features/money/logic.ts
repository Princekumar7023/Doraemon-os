import type { Split } from './split';
import type { Kind } from './validators';

export type Transaction = {
  id: string;
  kind: Kind;
  amount: number;
  category: string;
  note: string | null;
  occurred_on: string;
  source: 'manual' | 'ai';
  /** None counts under the default account. */
  account_id?: string | null;
  tags?: string[];
  /** 2 to 5 parts adding up to `amount`; none for an ordinary entry. */
  splits?: Split[] | null;
};

type Row = Pick<Transaction, 'kind' | 'amount' | 'occurred_on'>;

export type Totals = { expense: number; income: number; net: number };

/** Added in paise, so that 0.1 + 0.2 is 0.3. */
export function totals(rows: Pick<Row, 'kind' | 'amount'>[]): Totals {
  const paise = { expense: 0, income: 0 };
  for (const row of rows) paise[row.kind] += Math.round(Number(row.amount) * 100);
  return {
    expense: paise.expense / 100,
    income: paise.income / 100,
    net: (paise.income - paise.expense) / 100,
  };
}

/** `month` is YYYY-MM. `occurred_on` is already an India date, so no time zone is involved. */
export function monthTotals(rows: Row[], month: string): Totals {
  return totals(rows.filter((row) => row.occurred_on.startsWith(`${month}-`)));
}

export type DayGroup<T> = { day: string; expense: number; income: number; data: T[] };

/** One group per date, newest first; rows keep their order within a day. */
export function groupByDay<T extends Row>(rows: T[]): DayGroup<T>[] {
  const days = new Map<string, T[]>();
  for (const row of rows) {
    const day = days.get(row.occurred_on);
    if (day) day.push(row);
    else days.set(row.occurred_on, [row]);
  }
  return [...days]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([day, data]) => {
      const { expense, income } = totals(data);
      return { day, expense, income, data };
    });
}
