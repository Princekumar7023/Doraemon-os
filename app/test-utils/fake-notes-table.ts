/**
 * In-memory stand-in for `supabase.from('notes')`, covering only the calls the app makes.
 * It enforces the database's check constraints and `updated_at` trigger (supabase/migrations),
 * so a row the real table would refuse fails here too. A hard delete throws, so any test would
 * catch one.
 */
export type FakeNote = {
  id: string;
  title: string;
  body: string;
  folder: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

type Op = 'select' | 'upsert' | 'update';
type Call = { op: Op; payload?: unknown; filters: [string, unknown][] };
type Failure = { message: string; code?: string };

/** Postgres `length()` counts characters, not UTF-16 units. */
const length = (text: string) => [...text].length;

const violation = (row: FakeNote): string | null => {
  if (length(row.title) > 500) return 'notes_title_check';
  if (length(row.body) > 100_000) return 'notes_body_check';
  const folder = length(row.folder.replace(/^ +| +$/g, ''));
  if (folder < 1 || folder > 100) return 'notes_folder_check';
  return null;
};

export function createFakeNotesTable() {
  let nextId = 0;
  const table = {
    rows: [] as FakeNote[],
    calls: [] as Call[],
    /** Set to make every request fail, as it does when the phone is offline. */
    error: null as Failure | null,
    /** Set to lose the answer of the next write after the server has already applied it. */
    loseNextReply: false,

    add(row: Partial<FakeNote>): FakeNote {
      const at = row.updated_at ?? new Date().toISOString();
      const full: FakeNote = {
        id: `note-${++nextId}`,
        title: '',
        body: '',
        folder: 'Inbox',
        created_at: at,
        deleted_at: null,
        ...row,
        updated_at: at,
      };
      table.rows.push(full);
      return full;
    },

    reset() {
      table.rows = [];
      table.calls = [];
      table.error = null;
      table.loseNextReply = false;
      nextId = 0;
    },

    writes: () => table.calls.filter((call) => call.op !== 'select'),

    from(name: string) {
      if (name !== 'notes') throw new Error(`Unexpected table: ${name}`);
      const call: Call = { op: 'select', filters: [] };
      let single = false;
      let limit = Infinity;
      let order: { column: keyof FakeNote; ascending: boolean } | null = null;

      const run = (): { data: unknown; error: Failure | null } => {
        table.calls.push(call);
        if (table.error) return { data: null, error: table.error };

        const now = new Date().toISOString();
        let found: FakeNote[];

        if (call.op === 'upsert') {
          const incoming = call.payload as Partial<FakeNote> & { id: string };
          const old = table.rows.find((row) => row.id === incoming.id);
          const merged: FakeNote = {
            title: '',
            body: '',
            folder: 'Inbox',
            created_at: now,
            deleted_at: null,
            ...old,
            ...incoming,
            updated_at: now,
          };
          const bad = violation(merged);
          if (bad) return { data: null, error: { message: bad } };
          if (old) Object.assign(old, merged);
          else table.rows.push(merged);
          found = [merged];
        } else {
          found = table.rows.filter((row) =>
            call.filters.every(([column, value]) => row[column as keyof FakeNote] === value),
          );
          if (call.op === 'update') {
            found.forEach((row) => Object.assign(row, call.payload, { updated_at: now }));
          }
          if (call.op === 'select' && order) {
            const { column, ascending } = order;
            found = [...found].sort(
              (a, b) => String(a[column]).localeCompare(String(b[column])) * (ascending ? 1 : -1),
            );
          }
        }

        if (call.op !== 'select' && table.loseNextReply) {
          table.loseNextReply = false;
          return { data: null, error: { message: 'connection lost' } };
        }

        const data = found.slice(0, limit).map((row) => ({ ...row }));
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
        order(column: keyof FakeNote, options?: { ascending?: boolean }) {
          order = { column, ascending: options?.ascending ?? true };
          return query;
        },
        limit(count: number) {
          limit = count;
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
  return table;
}
