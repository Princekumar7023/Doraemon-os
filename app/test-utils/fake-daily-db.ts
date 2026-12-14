/**
 * In-memory stand-in for `daily_cache` and the `interests` of `user_settings`, covering only the
 * calls the app makes. One row per kind and day, as the table's primary key has it.
 */
export type FakeDailyRow = { kind: string; day: string; payload: unknown };
type Failure = { message: string; code?: string };

export function createFakeDailyDb() {
  const db = {
    rows: [] as FakeDailyRow[],
    writes: [] as FakeDailyRow[],
    interests: 'technology, money, health, productivity',
    /** Set to make every request fail. */
    error: null as Failure | null,
    /** Set to make writes fail; reads keep working. */
    writeError: null as Failure | null,

    reset() {
      db.rows = [];
      db.writes = [];
      db.error = null;
      db.writeError = null;
    },

    from(table: 'daily_cache' | 'user_settings') {
      const where: Partial<Record<'kind' | 'day', string>> = {};
      let latest = false;
      let prefix: string | null = null;
      let many = false;
      let write: FakeDailyRow | null = null;

      const run = () => {
        if (db.error) return { data: null, error: db.error };
        if (table === 'user_settings') return { data: { interests: db.interests }, error: null };
        if (write) {
          if (db.writeError) return { data: null, error: db.writeError };
          const row = write;
          db.writes.push(row);
          db.rows = db.rows.filter((old) => old.kind !== row.kind || old.day !== row.day);
          db.rows.push(row);
          return { data: null, error: null };
        }
        const found = db.rows
          .filter((row) => Object.entries(where).every(([key, value]) => row[key as 'kind'] === value))
          .filter((row) => prefix === null || row.kind.startsWith(prefix))
          .sort((a, b) => (latest ? b.day.localeCompare(a.day) : 0));
        if (many) return { data: found.map((row) => ({ payload: row.payload })), error: null };
        return { data: found[0] ? { payload: found[0].payload } : null, error: null };
      };

      const query = {
        select: () => query,
        eq: (column: 'kind' | 'day', value: string) => {
          where[column] = value;
          return query;
        },
        like: (_column: 'kind', pattern: string) => {
          prefix = pattern.replace(/%$/, '');
          many = true;
          return query;
        },
        order: () => {
          latest = true;
          return query;
        },
        limit: () => query,
        maybeSingle: () => query,
        upsert: (row: FakeDailyRow) => {
          write = JSON.parse(JSON.stringify(row)) as FakeDailyRow;
          return query;
        },
        then: (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) =>
          Promise.resolve(run()).then(resolve, reject),
      };
      return query;
    },
  };
  return db;
}
