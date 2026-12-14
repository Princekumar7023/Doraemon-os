/**
 * In-memory stand-in for `supabase.from('transactions')`, covering only the calls the app makes.
 * It enforces the database's check constraints (supabase/migrations), so a row the real table
 * would refuse fails here too. A hard delete throws, so any test would catch one.
 */
import { CATEGORIES } from '../src/lib/categories';

export type FakeTransaction = {
  id: string;
  kind: 'expense' | 'income';
  amount: number;
  category: string;
  note: string | null;
  occurred_on: string;
  source: string;
  deleted_at: string | null;
  account_id?: string | null;
  tags?: string[];
  splits?: { category: string; amount: number }[] | null;
};

type Op = 'select' | 'upsert' | 'update';
type Call = { op: Op; payload?: unknown; filters: [string, unknown][] };
type Failure = { message: string; code?: string };

const violation = (row: FakeTransaction): string | null => {
  if (!['manual', 'ai'].includes(row.source)) return 'transactions_source_check';
  if (!(Math.round(row.amount * 100) / 100 > 0)) return 'transactions_amount_check';
  if (!(CATEGORIES[row.kind] as readonly string[] | undefined)?.includes(row.category)) {
    return 'transactions_category_check';
  }
  const tags = row.tags ?? [];
  if (
    row.tags === null ||
    tags.length > 5 ||
    new Set(tags.map((tag) => tag.toLowerCase())).size !== tags.length ||
    tags.some((tag) => !/^[^\s#,]{1,30}$/u.test(tag))
  ) {
    return 'transactions_tags_check';
  }
  if (row.splits) {
    const names: readonly string[] = CATEGORIES[row.kind];
    const paise = row.splits.reduce((sum, part) => sum + Math.round(part.amount * 100), 0);
    if (
      row.splits.length < 2 ||
      row.splits.length > 5 ||
      row.splits.some((part) => !(part.amount > 0) || !names.includes(part.category)) ||
      paise !== Math.round(row.amount * 100)
    ) {
      return 'transactions_splits_check';
    }
  }
  return null;
};

export function createFakeTransactionsTable() {
  let nextId = 0;
  const table = {
    rows: [] as FakeTransaction[],
    calls: [] as Call[],
    /** Set to make every request fail, as it does when the phone is offline. */
    error: null as Failure | null,
    /** Set to leave every request unanswered, as on a very slow network. */
    hang: false,
    /** Set to lose the answer of the next write after the server has already applied it. */
    loseNextReply: false,

    add(row: Partial<FakeTransaction> & { occurred_on: string }): FakeTransaction {
      const full: FakeTransaction = {
        id: `tx-${++nextId}`,
        kind: 'expense',
        amount: 100,
        category: 'Other',
        note: '',
        source: 'manual',
        deleted_at: null,
        account_id: null,
        tags: [],
        splits: null,
        ...row,
      };
      table.rows.push(full);
      return full;
    },

    reset() {
      table.rows = [];
      table.calls = [];
      table.error = null;
      table.hang = false;
      table.loseNextReply = false;
      nextId = 0;
    },

    writes: () => table.calls.filter((call) => call.op !== 'select'),

    from(name: string) {
      if (name !== 'transactions') throw new Error(`Unexpected table: ${name}`);
      const call: Call = { op: 'select', filters: [] };
      let single = false;
      let limit = Infinity;
      let from = 0;

      const run = (): { data: unknown; error: Failure | null } => {
        table.calls.push(call);
        if (table.error) return { data: null, error: table.error };

        const matches = (row: FakeTransaction) =>
          call.filters.every(([column, value]) => row[column as keyof FakeTransaction] === value);
        let found: FakeTransaction[] = [];

        if (call.op === 'upsert') {
          const incoming = call.payload as FakeTransaction[];
          const merged = incoming.map((row) => ({
            ...(table.rows.find((old) => old.id === row.id) ?? { deleted_at: null }),
            ...row,
          }));
          // One statement: either every row is accepted or none is.
          const bad = merged.map(violation).find(Boolean);
          if (bad) return { data: null, error: { message: bad } };
          merged.forEach((row) => {
            const at = table.rows.findIndex((old) => old.id === row.id);
            if (at === -1) table.rows.push(row);
            else table.rows[at] = row;
          });
        } else {
          found = table.rows.filter(matches);
          if (call.op === 'update') {
            const patch = call.payload as Partial<FakeTransaction>;
            const bad = found.map((row) => violation({ ...row, ...patch })).find(Boolean);
            if (bad) return { data: null, error: { message: bad } };
            found.forEach((row) => Object.assign(row, patch));
          }
          if (call.op === 'select') {
            found = [...found].sort((a, b) => b.occurred_on.localeCompare(a.occurred_on));
          }
        }

        if (call.op !== 'select' && table.loseNextReply) {
          table.loseNextReply = false;
          return { data: null, error: { message: 'connection lost' } };
        }

        const data = found.slice(from, from + limit).map((row) => ({ ...row }));
        if (!single) return { data, error: null };
        return data.length === 1
          ? { data: data[0], error: null }
          : { data: null, error: { message: 'no rows' } };
      };

      const filter = (column: string, value: unknown) => {
        call.filters.push([column, value]);
        return query;
      };
      const query = {
        select: () => query,
        upsert(payload: unknown, options?: { onConflict?: string }) {
          if (options?.onConflict !== 'id') throw new Error('upsert must be on id');
          call.op = 'upsert';
          call.payload = payload;
          return query;
        },
        insert(): never {
          throw new Error('Use upsert on id, so that a retry cannot save twice');
        },
        update(payload: unknown) {
          call.op = 'update';
          call.payload = payload;
          return query;
        },
        delete(): never {
          throw new Error('Hard delete is not allowed: set deleted_at instead');
        },
        eq: filter,
        is: filter,
        order: () => query,
        limit(count: number) {
          limit = count;
          return query;
        },
        range(start: number, end: number) {
          from = start;
          limit = end - start + 1;
          return query;
        },
        single() {
          single = true;
          return query;
        },
        then<A, B>(
          resolve: (value: ReturnType<typeof run>) => A,
          reject?: (reason: unknown) => B,
        ) {
          const answer = table.hang ? new Promise<never>(() => {}) : Promise.resolve().then(run);
          return answer.then(resolve, reject);
        },
      };
      return query;
    },
  };
  return table;
}
