/**
 * In-memory `suggestions` and `tasks` tables for the Suggestions tests. Enforces one card per
 * (source_kind, source_ref) and soft delete only (a hard delete throws).
 */
type Row = Record<string, unknown>;

export function createFakeSuggestionsTable() {
  const rows: { suggestions: Row[]; tasks: Row[] } = { suggestions: [], tasks: [] };
  let failNext: Error | null = null;

  function query(table: 'suggestions' | 'tasks') {
    const filters: ((row: Row) => boolean)[] = [];
    let limit = Infinity;
    let order: { key: string; ascending: boolean } | null = null;
    let action: { kind: 'select' } | { kind: 'update'; change: Row } = { kind: 'select' };

    const run = (): { data: unknown; error: unknown } => {
      if (failNext) {
        const error = failNext;
        failNext = null;
        return { data: null, error };
      }
      let found = rows[table].filter((row) => filters.every((keep) => keep(row)));
      if (action.kind === 'update') {
        const change = action.change;
        found.forEach((row) => Object.assign(row, change));
        return { data: found.map((row) => ({ id: row.id })), error: null };
      }
      if (order) {
        const { key, ascending } = order;
        found = [...found].sort((a, b) => (String(a[key]) < String(b[key]) ? -1 : 1) * (ascending ? 1 : -1));
      }
      return { data: found.slice(0, limit).map((row) => ({ ...row })), error: null };
    };

    const chain = {
      select: () => chain,
      is: (key: string, value: unknown) => (filters.push((row) => (row[key] ?? null) === value), chain),
      eq: (key: string, value: unknown) => (filters.push((row) => row[key] === value), chain),
      in: (key: string, values: unknown[]) => (filters.push((row) => values.includes(row[key])), chain),
      order: (key: string, { ascending }: { ascending: boolean }) => ((order = { key, ascending }), chain),
      limit: (count: number) => ((limit = count), chain),
      update: (change: Row) => ((action = { kind: 'update', change }), chain),
      single: () => {
        const result = run();
        const list = result.data as Row[] | null;
        if (result.error) return Promise.resolve(result);
        return Promise.resolve(list && list.length === 1 ? { data: list[0], error: null } : { data: null, error: new Error('not one row') });
      },
      maybeSingle: () => {
        const result = run();
        const list = result.data as Row[] | null;
        if (result.error) return Promise.resolve(result);
        return Promise.resolve(list && list.length > 1 ? { data: null, error: new Error('many rows') } : { data: list?.[0] ?? null, error: null });
      },
      then: (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) =>
        Promise.resolve(run()).then(resolve, reject),
      upsert: (input: Row | Row[], options?: { ignoreDuplicates?: boolean }) => {
        const list = Array.isArray(input) ? input : [input];
        const upsertChain = {
          select: () => upsertChain,
          single: () => upsertChain.then((value) => value),
          then: (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) => {
            if (failNext) {
              const error = failNext;
              failNext = null;
              return Promise.resolve({ data: null, error }).then(resolve, reject);
            }
            for (const row of list) {
              const same = rows[table].find((kept) =>
                table === 'suggestions'
                  ? kept.source_kind === row.source_kind && kept.source_ref === row.source_ref
                  : kept.id === row.id,
              );
              if (same && options?.ignoreDuplicates) continue;
              if (same) Object.assign(same, row);
              else rows[table].push({ deleted_at: null, ...row });
            }
            return Promise.resolve({ data: list[0] ?? null, error: null }).then(resolve, reject);
          },
        };
        return upsertChain;
      },
      delete: () => {
        throw new Error('hard delete is not allowed');
      },
    };
    return chain;
  }

  return {
    rows,
    from: (table: string) => query(table as 'suggestions' | 'tasks'),
    failNext: (error: Error) => {
      failNext = error;
    },
    reset: () => {
      rows.suggestions = [];
      rows.tasks = [];
      failNext = null;
    },
  };
}
