/**
 * In-memory stand-in for `supabase.from('tasks')`, covering only the calls the app makes.
 * No network and no Supabase project. A hard delete throws, so any test would catch one.
 */
export type FakeRow = {
  id: string;
  title: string;
  notes: string | null;
  due_at: string | null;
  priority: number;
  done_at: string | null;
  deleted_at: string | null;
};

type Op = 'select' | 'insert' | 'update';
type Call = { op: Op; payload?: Record<string, unknown>; filters: [string, unknown][] };

const violation = (row: FakeRow): string | null => {
  const title = [...row.title.replace(/^ +| +$/g, '')].length;
  if (title < 1 || title > 500) return 'tasks_title_check';
  return [1, 2, 3].includes(row.priority) ? null : 'tasks_priority_check';
};

export function createFakeTasksTable() {
  let nextId = 0;
  const table = {
    rows: [] as FakeRow[],
    calls: [] as Call[],
    /** Set to make every request fail, as it does when the phone is offline. */
    error: null as { message: string; code?: string } | null,

    add(row: Partial<FakeRow> & { title: string }): FakeRow {
      const full: FakeRow = {
        id: `task-${++nextId}`,
        notes: null,
        due_at: null,
        priority: 2,
        done_at: null,
        deleted_at: null,
        ...row,
      };
      table.rows.push(full);
      return full;
    },

    reset() {
      table.rows = [];
      table.calls = [];
      table.error = null;
      nextId = 0;
    },

    writes: () => table.calls.filter((call) => call.op !== 'select'),

    from(name: string) {
      // Recently Deleted also asks for notes; this fake has none.
      if (name === 'notes') return emptyQuery();
      if (name !== 'tasks') throw new Error(`Unexpected table: ${name}`);
      const call: Call = { op: 'select', filters: [] };
      let single = false;
      const excluded: string[] = [];

      const run = () => {
        table.calls.push(call);
        if (table.error) return { data: null, error: table.error };

        const matches = (row: FakeRow) =>
          call.filters.every(([column, value]) => row[column as keyof FakeRow] === value);
        let found: FakeRow[];
        if (call.op === 'insert') {
          found = [table.add(call.payload as { title: string })];
        } else {
          found = table.rows.filter(
            (row) => matches(row) && excluded.every((column) => row[column as keyof FakeRow] !== null),
          );
          if (call.op === 'update') {
            const bad = found.map((row) => violation({ ...row, ...call.payload })).find(Boolean);
            if (bad) return { data: null, error: { message: bad } };
            found.forEach((row) => Object.assign(row, call.payload));
          }
        }

        const data = found.map((row) => ({ ...row }));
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
        insert(payload: Record<string, unknown>) {
          call.op = 'insert';
          call.payload = payload;
          return query;
        },
        update(payload: Record<string, unknown>) {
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
        limit: () => query,
        /** Only `not('deleted_at', 'is', null)`, as Recently Deleted asks. */
        not(column: string) {
          excluded.push(column);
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
          return Promise.resolve().then(run).then(resolve, reject);
        },
      };
      return query;
    },
  };

  function emptyQuery() {
    const query = {
      select: () => query,
      not: () => query,
      is: () => query,
      order: () => query,
      limit: () => query,
      then<A>(resolve: (value: { data: never[]; error: null }) => A) {
        return Promise.resolve({ data: [] as never[], error: null }).then(resolve);
      },
    };
    return query;
  }

  return table;
}
