/**
 * In-memory stand-in for `supabase.from(...)` for the tables the Assistant reads and writes,
 * covering only the calls the app makes. It enforces the columns and the check constraints of
 * supabase/migrations, so a row the real table would refuse fails here too. A hard delete throws.
 */
type Row = Record<string, unknown>;
type Failure = { message: string; code?: string };

export type Name = 'tasks' | 'transactions' | 'notes' | 'water_logs' | 'meal_logs' | 'user_settings';

/** The columns a client may send on a write. */
const WRITABLE: Record<Exclude<Name, 'user_settings'>, string[]> = {
  tasks: ['id', 'title', 'notes', 'due_at', 'priority'],
  transactions: ['id', 'kind', 'amount', 'category', 'note', 'occurred_on', 'source'],
  notes: ['id', 'title', 'body', 'folder'],
  water_logs: ['id', 'ml'],
  meal_logs: ['id', 'description', 'calories', 'estimated', 'items', 'protein_g', 'carbs_g', 'fat_g', 'fibre_g'],
};

const EXPENSE = ['Food', 'Transport', 'Bills', 'Shopping', 'Health', 'Education', 'Entertainment', 'Rent', 'Savings', 'Other'];
const INCOME = ['Salary', 'Freelance', 'Gift', 'Other'];

const chars = (value: unknown) => (typeof value === 'string' ? [...value.trim()].length : -1);
const whole = (value: unknown, min: number, max: number) =>
  Number.isInteger(value) && (value as number) >= min && (value as number) <= max;

function violation(table: Name, row: Row): string | null {
  if (table === 'user_settings') return 'permission denied for table user_settings';
  const unknown = Object.keys(row).find((column) => !WRITABLE[table].includes(column));
  if (unknown) return `column ${unknown} does not exist`;
  if (typeof row.id !== 'string' || row.id === '') return 'id must be a uuid';
  switch (table) {
    case 'tasks':
      if (chars(row.title) < 1 || chars(row.title) > 500) return 'tasks_title_check';
      return whole(row.priority, 1, 3) ? null : 'tasks_priority_check';
    case 'transactions': {
      const amount = row.amount as number;
      if (!(typeof amount === 'number' && amount > 0 && amount < 10_000_000_000)) return 'transactions_amount_check';
      if (row.kind !== 'expense' && row.kind !== 'income') return 'transactions_kind_check';
      const allowed = row.kind === 'expense' ? EXPENSE : INCOME;
      if (!allowed.includes(row.category as string)) return 'transactions_category_check';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(row.occurred_on))) return 'invalid date';
      return row.source === 'manual' || row.source === 'ai' ? null : 'transactions_source_check';
    }
    case 'notes':
      return chars(row.title) > 500 || chars(row.body) > 100_000 ? 'notes_check' : null;
    case 'water_logs':
      return whole(row.ml, 1, 5000) ? null : 'water_logs_ml_check';
    case 'meal_logs':
      if (chars(row.description) < 1 || chars(row.description) > 1000) return 'meal_logs_description_check';
      return whole(row.calories, 0, 20_000) ? null : 'meal_logs_calories_check';
  }
}

export function createFakeAssistantDb() {
  const db = {
    rows: {
      tasks: [] as Row[],
      transactions: [] as Row[],
      notes: [] as Row[],
      water_logs: [] as Row[],
      meal_logs: [] as Row[],
    } as Record<Exclude<Name, 'user_settings'>, Row[]>,
    /** Every write, in order. */
    writes: [] as { table: Name; payload: Row }[],
    /** Set to make every request fail. */
    error: null as Failure | null,
    /** Set to make the next writes fail; reads keep working. */
    writeError: null as Failure | null,

    reset() {
      for (const name of Object.keys(db.rows) as (keyof typeof db.rows)[]) db.rows[name] = [];
      db.writes = [];
      db.error = null;
      db.writeError = null;
    },

    from(name: string) {
      if (!['tasks', 'transactions', 'notes', 'water_logs', 'meal_logs', 'user_settings'].includes(name)) {
        throw new Error(`Unexpected table: ${name}`);
      }
      const table = name as Name;
      let write: Row | null = null;
      let single = false;
      let liveOnly = false;

      const run = () => {
        if (db.error) return { data: null, error: db.error };
        if (write) {
          db.writes.push({ table, payload: write });
          if (db.writeError) return { data: null, error: db.writeError };
          const bad = violation(table, write);
          if (bad) return { data: null, error: { message: bad, code: '23514' } };
          const rows = db.rows[table as keyof typeof db.rows];
          const at = rows.findIndex((row) => row.id === write!.id);
          const saved = { deleted_at: null, logged_at: '2026-12-13T05:00:00.000Z', ...rows[at], ...write };
          if (at >= 0) rows[at] = saved;
          else rows.push(saved);
          return { data: single ? { ...saved } : [{ ...saved }], error: null };
        }
        if (table === 'user_settings') {
          return { data: { water_goal_ml: 3000, calorie_goal: 2000 }, error: null };
        }
        const found = db.rows[table].filter((row) => !liveOnly || row.deleted_at == null);
        return { data: found.map((row) => ({ ...row })), error: null };
      };

      const query = {
        select: () => query,
        upsert(payload: Row, options?: { onConflict?: string }) {
          if (options?.onConflict !== 'id') throw new Error('upsert must name onConflict: id');
          write = payload;
          return query;
        },
        insert(): never {
          throw new Error('The Assistant saves with an upsert on its own id, so a retry cannot duplicate');
        },
        update(): never {
          throw new Error('The Assistant never changes a saved row');
        },
        delete(): never {
          throw new Error('Hard delete is not allowed');
        },
        is(column: string, value: unknown) {
          if (column === 'deleted_at' && value === null) liveOnly = true;
          return query;
        },
        eq: () => query,
        gte: () => query,
        lt: () => query,
        order: () => query,
        limit: () => query,
        range: () => query,
        single() {
          single = true;
          return query;
        },
        maybeSingle() {
          single = true;
          return query;
        },
        then<A, B>(resolve: (value: ReturnType<typeof run>) => A, reject?: (reason: unknown) => B) {
          return Promise.resolve().then(run).then(resolve, reject);
        },
      };
      return query;
    },
  };
  return db;
}
