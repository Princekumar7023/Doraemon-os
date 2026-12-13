/**
 * In-memory stand-in for `habits` and `habit_logs`, covering only the calls the app makes. A hard
 * delete throws, so any test would catch one.
 */
type Row = Record<string, unknown>;
type Failure = { message: string; code?: string };

export function createFakeHabitTables() {
  let nextId = 0;
  const table = {
    habits: [] as Row[],
    logs: [] as Row[],
    writes: [] as { table: string; op: string; payload: Row }[],
    /** Set to make every request fail, as it does when the phone is offline. */
    error: null as Failure | null,

    addHabit(row: Row & { name: string }): Row {
      const full = {
        id: `habit-${++nextId}`,
        icon: 'barbell',
        remind_time: null,
        archived_at: null,
        created_at: `2026-12-01T00:00:${String(nextId).padStart(2, '0')}Z`,
        deleted_at: null,
        ...row,
      };
      table.habits.push(full);
      return full;
    },

    tick(habitId: string, ...days: string[]) {
      for (const day of days) table.logs.push({ habit_id: habitId, day, deleted_at: null });
    },

    reset() {
      table.habits = [];
      table.logs = [];
      table.writes = [];
      table.error = null;
      nextId = 0;
    },

    from(name: string) {
      if (name !== 'habits' && name !== 'habit_logs') throw new Error(`Unexpected table: ${name}`);
      const rows = () => (name === 'habits' ? table.habits : table.logs);
      const filters: [string, unknown][] = [];
      let op = 'select';
      let payload: Row = {};
      let keys: string[] = [];
      let range: [number, number] | null = null;
      let single = false;

      const run = () => {
        if (table.error) return { data: null, error: table.error };
        let found = rows().filter((row) => filters.every(([column, value]) => row[column] === value));
        if (op === 'upsert') {
          table.writes.push({ table: name, op, payload });
          const old = rows().find((row) => keys.every((key) => row[key] === payload[key]));
          if (old) Object.assign(old, payload);
          else if (name === 'habits') table.addHabit(payload as Row & { name: string });
          else rows().push({ ...payload });
          found = [rows().find((row) => keys.every((key) => row[key] === payload[key]))!];
        } else if (op === 'update') {
          table.writes.push({ table: name, op, payload });
          found.forEach((row) => Object.assign(row, payload));
        }
        if (range) found = found.slice(range[0], range[1] + 1);
        const data = found.map((row) => ({ ...row }));
        if (!single) return { data, error: null };
        return data.length === 1
          ? { data: data[0], error: null }
          : { data: null, error: { message: 'no rows' } };
      };

      const filter = (column: string, value: unknown) => {
        filters.push([column, value]);
        return query;
      };
      const query = {
        select: () => query,
        upsert(row: Row, options: { onConflict: string }) {
          op = 'upsert';
          payload = row;
          keys = options.onConflict.split(',');
          return query;
        },
        update(row: Row) {
          op = 'update';
          payload = row;
          return query;
        },
        delete(): never {
          throw new Error('Hard delete is not allowed: set deleted_at instead');
        },
        eq: filter,
        is: filter,
        order: () => query,
        range(from: number, to: number) {
          range = [from, to];
          return query;
        },
        single() {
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
  return table;
}
