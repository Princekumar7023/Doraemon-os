import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

import type { Transaction } from './logic';
import { readSplits, type Split } from './split';
import type { ParsedEntry } from './validators';

/** The id is chosen on the phone before the first attempt, so a retry cannot save twice. */
export type NewEntry = ParsedEntry & {
  id: string;
  account_id?: string | null;
  tags?: string[];
  splits?: Split[] | null;
};
export type NewTransactions = { entries: NewEntry[]; source: Transaction['source'] };

const KEY = ['transactions'] as const;
const COLUMNS = 'id, kind, amount, category, note, occurred_on, source, account_id, tags, splits';
const WRITE = { mutationKey: KEY, scope: { id: 'transactions' } };

function toTransaction(row: Transaction): Transaction {
  return { ...row, tags: row.tags ?? [], splits: readSplits(row.splits) };
}

// Read page by page: the month views and the six-month trend need every entry, not the newest
// thousand. The page is the server's own row limit; the page cap only stops a runaway loop.
const PAGE = 1000;
const MAX_PAGES = 30;

async function fetchTransactions(): Promise<Transaction[]> {
  const rows: Transaction[] = [];
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const { data, error } = await supabase
      .from('transactions')
      .select(COLUMNS)
      .is('deleted_at', null)
      .order('occurred_on', { ascending: false })
      .order('created_at', { ascending: false })
      // Entries saved together share their time, so pages need a last word on the order.
      .order('id')
      .range(page * PAGE, (page + 1) * PAGE - 1);
    if (error) throw error;
    rows.push(...(data as Transaction[]).map(toTransaction));
    if (data.length < PAGE) break;
  }
  return rows;
}

export function useTransactions() {
  return useQuery({ queryKey: KEY, queryFn: fetchTransactions });
}

/** Changes the cached list, if it has been loaded. */
function edit(client: QueryClient, change: (rows: Transaction[]) => Transaction[]) {
  client.setQueryData<Transaction[]>(KEY, (rows) => rows && change(rows));
}

// Reload from the server after the last pending write; earlier ones would bring back old rows.
function reloadWhenIdle(client: QueryClient) {
  if (client.isMutating({ mutationKey: KEY }) === 1) {
    void client.invalidateQueries({ queryKey: KEY });
  }
}

export function useAddTransactions() {
  const client = useQueryClient();
  const toRows = ({ entries, source }: NewTransactions): Transaction[] =>
    // Every row names every column: in one statement a missing one would be written as null.
    entries.map(({ id, kind, amount, category, note, date, account_id, tags, splits }) => ({
      id,
      kind,
      amount,
      category,
      note,
      occurred_on: date,
      source,
      account_id: account_id ?? null,
      tags: tags ?? [],
      splits: splits ?? null,
    }));

  return useMutation({
    ...WRITE,
    // One statement, so either every entry is saved or none is.
    mutationFn: async (input: NewTransactions) => {
      const { error } = await supabase.from('transactions').upsert(toRows(input), { onConflict: 'id' });
      if (error) throw error;
    },
    onMutate: () => client.cancelQueries({ queryKey: KEY }),
    onSuccess: (_data, input) => {
      const added = toRows(input);
      const ids = new Set(added.map((row) => row.id));
      edit(client, (rows) => [...added, ...rows.filter((row) => !ids.has(row.id))]);
    },
    onSettled: () => reloadWhenIdle(client),
  });
}

/** Changes a saved entry in place. Where it first came from (`source`) does not change. */
export function useUpdateTransaction() {
  const client = useQueryClient();
  return useMutation({
    ...WRITE,
    // What is left out (undefined) is not sent, and so stays as it is.
    mutationFn: async ({ id, kind, amount, category, note, date, account_id, tags, splits }: NewEntry) => {
      const { data, error } = await supabase
        .from('transactions')
        .update({ kind, amount, category, note, occurred_on: date, account_id, tags, splits })
        .eq('id', id)
        .is('deleted_at', null)
        .select(COLUMNS)
        .single();
      if (error) throw error;
      return toTransaction(data as Transaction);
    },
    onMutate: () => client.cancelQueries({ queryKey: KEY }),
    onSuccess: (saved) => edit(client, (rows) => rows.map((r) => (r.id === saved.id ? saved : r))),
    onSettled: () => reloadWhenIdle(client),
  });
}

/** Soft delete: the row stays in the database with `deleted_at` set. */
export function useDeleteTransaction() {
  const client = useQueryClient();
  return useMutation({
    ...WRITE,
    mutationFn: async (row: Transaction) => {
      // Asking for the row back makes "nothing was updated" an error, not a silent success.
      const { error } = await supabase
        .from('transactions')
        .update({ deleted_at: new Date().toISOString() })
        .eq('id', row.id)
        .select('id')
        .single();
      if (error) throw error;
    },
    onMutate: async (row) => {
      await client.cancelQueries({ queryKey: KEY });
      edit(client, (rows) => rows.filter((r) => r.id !== row.id));
    },
    onError: (_error, row) =>
      edit(client, (rows) => [...rows.filter((r) => r.id !== row.id), row]),
    onSettled: () => reloadWhenIdle(client),
  });
}
