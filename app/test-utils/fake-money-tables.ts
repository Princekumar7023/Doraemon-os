/**
 * In-memory stand-in for `supabase.from('budgets' | 'savings_goals')`, covering only the calls the
 * app makes. It enforces the constraints of supabase/migrations (the category list, limits above
 * nothing, one budget per category, one live goal), so what the real tables would refuse fails here
 * too. A hard delete throws.
 */
import { BUDGET_CATEGORIES } from '../src/features/budgets/logic';

type Row = Record<string, unknown>;
type Failure = { message: string; code?: string };
export type MoneyTable = 'budgets' | 'savings_goals' | 'accounts' | 'bills';

/** Every user has it (the migration and the new-user trigger make it). */
export const CASH_ID = 'account-cash';
const cash = (): Row => ({
  id: CASH_ID,
  name: 'Cash',
  kind: 'cash',
  opening_balance: 0,
  is_default: true,
  deleted_at: null,
});

const WRITABLE: Record<MoneyTable, string[]> = {
  budgets: ['category', 'monthly_limit', 'deleted_at'],
  savings_goals: ['id', 'name', 'target', 'saved', 'target_date', 'deleted_at'],
  accounts: ['id', 'name', 'kind', 'opening_balance', 'deleted_at'],
  bills: [
    'id', 'name', 'amount', 'due_on', 'first_due_on', 'repeat_rule', 'remind_days', 'remind_style', 'category',
    'deleted_at',
  ],
};

const paise = (value: unknown) => Math.round(Number(value) * 100);

function violation(table: MoneyTable, row: Row, others: Row[]): Failure | null {
  const check = (message: string) => ({ message, code: '23514' });
  if (table === 'budgets') {
    if (!BUDGET_CATEGORIES.includes(row.category as string)) return check('budgets_category_check');
    return paise(row.monthly_limit) > 0 ? null : check('budgets_monthly_limit_check');
  }
  const name = typeof row.name === 'string' ? row.name.trim() : '';
  if (table === 'bills') {
    if (name !== row.name || name.length < 1 || name.length > 80) return check('bills_name_check');
    if (row.amount !== null && !(paise(row.amount) > 0)) return check('bills_amount_check');
    if (!['none', 'weekly', 'monthly', 'yearly'].includes(row.repeat_rule as string)) return check('bills_repeat_check');
    if (![0, 1, 3].includes(row.remind_days as number)) return check('bills_remind_days_check');
    return String(row.due_on) >= String(row.first_due_on) ? null : check('bills_due_after_first');
  }
  if (table === 'accounts') {
    if (name !== row.name || name.length < 1 || name.length > 40) return check('accounts_name_check');
    if (!['cash', 'bank', 'upi', 'wallet', 'other'].includes(row.kind as string)) return check('accounts_kind_check');
    if (row.is_default && row.deleted_at !== null) return check('accounts_default_stays');
    const taken = others.some(
      (other) => other.deleted_at === null && String(other.name).toLowerCase() === name.toLowerCase(),
    );
    return row.deleted_at === null && taken ? { message: 'accounts_name_idx', code: '23505' } : null;
  }
  if (name.length < 1 || name.length > 200) return check('savings_goals_name_check');
  if (!(paise(row.target) > 0)) return check('savings_goals_target_check');
  if (!(paise(row.saved) >= 0)) return check('savings_goals_saved_check');
  if (row.target_date !== null && !/^\d{4}-\d{2}-\d{2}$/.test(String(row.target_date))) {
    return { message: 'invalid date', code: '22007' };
  }
  if (row.deleted_at === null && others.some((other) => other.deleted_at === null)) {
    return { message: 'savings_goals_one_live_idx', code: '23505' };
  }
  return null;
}

export function createFakeMoneyTables() {
  let nextId = 0;
  const db = {
    rows: { budgets: [] as Row[], savings_goals: [] as Row[], accounts: [cash()], bills: [] as Row[] },
    writes: [] as { table: MoneyTable; op: 'upsert' | 'update'; payload: Row }[],
    /** Set to make every request fail. */
    error: null as Failure | null,
    /** Set to leave every request unanswered, as on a very slow network. */
    hang: false,
    /** Set to lose the answer of the next write after it has been applied. */
    loseNextReply: false,

    budget(category: string, monthly_limit: number, extra: Row = {}) {
      const row = { category, monthly_limit, deleted_at: null, ...extra };
      db.rows.budgets.push(row);
      return row;
    },

    bill(name: string, due_on: string, extra: Row = {}) {
      const row = {
        id: `bill-${name}`, name, amount: 500, due_on, first_due_on: due_on, repeat_rule: 'monthly',
        remind_days: 1, remind_style: 'alarm', category: 'Bills', archived_at: null, deleted_at: null, ...extra,
      };
      db.rows.bills.push(row);
      return row;
    },

    /** Every call to `pay_bill`, as sent. */
    payments: [] as Row[],

    /** The database's `pay_bill`, saving the expense into the given transactions table. */
    async rpc(
      name: string,
      args: Row,
      transactions: { rows: { id: string }[]; add: (row: never) => unknown },
    ): Promise<{ data: null; error: Failure | null }> {
      if (name !== 'pay_bill') throw new Error(`Unexpected function: ${name}`);
      db.payments.push(args);
      if (db.hang) return new Promise<never>(() => {});
      if (db.error) return { data: null, error: db.error };
      const bill = db.rows.bills.find((row) => row.id === args.p_bill_id);
      if (!bill) return { data: null, error: { message: 'no such bill', code: 'P0002' } };
      if (!transactions.rows.some((row) => row.id === args.p_transaction_id)) {
        if (bill.deleted_at !== null || bill.archived_at !== null || bill.due_on !== args.p_due_on) {
          return { data: null, error: { message: 'this bill has already moved on', code: '55000' } };
        }
        transactions.add({
          id: args.p_transaction_id,
          kind: 'expense',
          amount: args.p_amount,
          category: args.p_category,
          note: args.p_note,
          account_id: args.p_account_id,
          occurred_on: args.p_occurred_on,
          source: 'manual',
        } as never);
        if (bill.repeat_rule === 'none') bill.archived_at = new Date().toISOString();
        else bill.due_on = args.p_next_due_on;
      }
      if (db.loseNextReply) {
        db.loseNextReply = false;
        return { data: null, error: { message: 'TypeError: Network request failed', code: '' } };
      }
      return { data: null, error: null };
    },

    account(name: string, extra: Row = {}) {
      const row = { id: `account-${name}`, name, kind: 'bank', opening_balance: 0, is_default: false, deleted_at: null, ...extra };
      db.rows.accounts.push(row);
      return row;
    },

    goal(extra: Row = {}) {
      const row = { id: `goal-${++nextId}`, name: 'Phone', target: 30000, saved: 0, target_date: null, deleted_at: null, ...extra };
      db.rows.savings_goals.push(row);
      return row;
    },

    reset() {
      db.rows.budgets = [];
      db.rows.savings_goals = [];
      db.rows.accounts = [cash()];
      db.rows.bills = [];
      db.payments = [];
      db.writes = [];
      db.error = null;
      db.hang = false;
      db.loseNextReply = false;
      nextId = 0;
    },

    from(name: string) {
      if (name !== 'budgets' && name !== 'savings_goals' && name !== 'accounts' && name !== 'bills') throw new Error(`Unexpected table: ${name}`);
      const table: MoneyTable = name;
      const key = table === 'budgets' ? 'category' : 'id';
      let op: 'select' | 'upsert' | 'update' = 'select';
      let payload: Row = {};
      let single = false;
      const filters: [string, unknown][] = [];

      const run = (): { data: unknown; error: Failure | null } => {
        if (db.error) return { data: null, error: db.error };
        const rows = db.rows[table];
        const matches = (row: Row) => filters.every(([column, value]) => row[column] === value);
        let found = rows.filter(matches);

        if (op !== 'select') {
          db.writes.push({ table, op, payload });
          const unknown = Object.keys(payload).find((column) => !WRITABLE[table].includes(column));
          if (unknown) return { data: null, error: { message: `column ${unknown} does not exist`, code: '42703' } };
          const targets = op === 'update' ? found : [rows.find((row) => row[key] === payload[key])];
          for (const old of targets) {
            const defaults = {
              budgets: { deleted_at: null },
              savings_goals: { saved: 0, target_date: null, deleted_at: null },
              accounts: { opening_balance: 0, is_default: false, deleted_at: null },
              bills: { archived_at: null, deleted_at: null },
            }[table];
            const next = { ...defaults, ...old, ...payload };
            const bad = violation(table, next, rows.filter((row) => row !== old));
            if (bad) return { data: null, error: bad };
            if (old) Object.assign(old, next);
            else rows.push(next);
          }
          if (op === 'upsert') found = rows.filter((row) => row[key] === payload[key]);
          if (db.loseNextReply) {
            db.loseNextReply = false;
            return { data: null, error: { message: 'TypeError: Network request failed', code: '' } };
          }
        }

        const data = found.map((row) => ({ ...row }));
        if (!single) return { data, error: null };
        return data.length === 1 ? { data: data[0], error: null } : { data: null, error: { message: 'no rows' } };
      };

      const filter = (column: string, value: unknown) => {
        filters.push([column, value]);
        return query;
      };
      const query = {
        select: () => query,
        upsert(next: Row, options?: { onConflict?: string }) {
          const wanted = table === 'budgets' ? 'user_id,category' : 'id';
          if (options?.onConflict !== wanted) throw new Error(`upsert must name onConflict: ${wanted}`);
          op = 'upsert';
          payload = next;
          return query;
        },
        insert(): never {
          throw new Error('Use upsert, so that a retry cannot save twice');
        },
        update(next: Row) {
          op = 'update';
          payload = next;
          return query;
        },
        delete(): never {
          throw new Error('Hard delete is not allowed: set deleted_at instead');
        },
        eq: filter,
        is: filter,
        order: () => query,
        limit: () => query,
        single() {
          single = true;
          return query;
        },
        then<A, B>(resolve: (value: ReturnType<typeof run>) => A, reject?: (reason: unknown) => B) {
          const answer = db.hang ? new Promise<never>(() => {}) : Promise.resolve().then(run);
          return answer.then(resolve, reject);
        },
      };
      return query;
    },
  };
  return db;
}
