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
  locked?: boolean;
  remind_at?: string | null;
  remind_repeat?: string;
  remind_style?: string;
};

export type FakeFolder = { id: string; name: string; deleted_at: string | null };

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
    folders: [] as FakeFolder[],
    /** Database functions called, in order. */
    rpcs: [] as { name: string; args: Record<string, unknown> }[],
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

    /** The four database functions of the notes migration, behaving as their SQL does. */
    async rpc(name: string, args: Record<string, string> = {}) {
      table.rpcs.push({ name, args });
      if (table.error) return { data: null, error: table.error };
      const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
      const move = (from: string, to: string) =>
        table.rows.filter((row) => same(row.folder, from)).forEach((row) => (row.folder = to));
      if (name === 'rename_note_folder') {
        move(args.p_old, args.p_new);
        const made = table.folders.filter((f) => !f.deleted_at && same(f.name, args.p_old));
        made.forEach((f) => (f.name = args.p_new));
        if (made.length === 0) table.folders.push({ id: args.p_new, name: args.p_new, deleted_at: null });
      } else if (name === 'delete_note_folder') {
        move(args.p_name, 'Inbox');
        table.folders
          .filter((f) => same(f.name, args.p_name))
          .forEach((f) => (f.deleted_at = new Date().toISOString()));
      } else if (name === 'delete_forever') {
        table.rows = table.rows.filter((row) => !(row.id === args.p_id && row.deleted_at));
      } else if (name !== 'purge_deleted') {
        throw new Error(`Unexpected function: ${name}`);
      }
      return { data: null, error: null };
    },

    reset() {
      table.folders = [];
      table.rpcs = [];
      table.rows = [];
      table.calls = [];
      table.error = null;
      table.loseNextReply = false;
      nextId = 0;
    },

    writes: () => table.calls.filter((call) => call.op !== 'select'),

    from(name: string) {
      if (name === 'note_folders') return folderQuery();
      if (name === 'tasks') return emptyQuery();
      if (name !== 'notes') throw new Error(`Unexpected table: ${name}`);
      const call: Call = { op: 'select', filters: [] };
      let single = false;
      let limit = Infinity;
      let order: { column: keyof FakeNote; ascending: boolean } | null = null;
      const excluded: string[] = [];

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
          found = table.rows.filter(
            (row) =>
              call.filters.every(([column, value]) => row[column as keyof FakeNote] === value) &&
              excluded.every((column) => row[column as keyof FakeNote] !== null),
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
        /** Only `not('deleted_at', 'is', null)`, as Recently Deleted asks. */
        not(column: string) {
          excluded.push(column);
          return query;
        },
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
  /** note_folders: read the live ones, or upsert one by id. */
  function folderQuery() {
    let made: { id: string; name: string } | null = null;
    const run = () => {
      if (table.error) return { data: null, error: table.error };
      if (made) table.folders.push({ ...made, deleted_at: null });
      return { data: table.folders.filter((f) => !f.deleted_at).map((f) => ({ ...f })), error: null };
    };
    const query = {
      select: () => query,
      is: () => query,
      upsert(payload: { id: string; name: string }) {
        made = payload;
        return query;
      },
      then<A, B>(resolve: (value: ReturnType<typeof run>) => A, reject?: (reason: unknown) => B) {
        return Promise.resolve().then(run).then(resolve, reject);
      },
    };
    return query;
  }

  /** Recently Deleted also asks for tasks; this fake has none. */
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
