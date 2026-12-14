import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

import type { Account } from './logic';

const KEY = ['accounts'] as const;
const COLUMNS = 'id, name, kind, opening_balance, is_default';
const WRITE = { mutationKey: KEY, scope: { id: 'accounts' } };

async function fetchAccounts(): Promise<Account[]> {
  const { data, error } = await supabase
    .from('accounts')
    .select(COLUMNS)
    .is('deleted_at', null)
    .order('is_default', { ascending: false })
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data as Account[]).map((row) => ({
    id: row.id,
    name: row.name,
    kind: row.kind,
    opening_balance: Number(row.opening_balance),
    is_default: row.is_default,
  }));
}

export const useAccounts = () => useQuery({ queryKey: KEY, queryFn: fetchAccounts });

export type AccountInput = Pick<Account, 'id' | 'name' | 'kind' | 'opening_balance'>;

/** Adds or changes one. The id is chosen on the phone, so a retry cannot add two. */
export function useSaveAccount() {
  const client = useQueryClient();
  return useMutation({
    ...WRITE,
    mutationFn: async ({ id, name, kind, opening_balance }: AccountInput) => {
      const { error } = await supabase
        .from('accounts')
        .upsert({ id, name, kind, opening_balance }, { onConflict: 'id' });
      if (error) throw error;
    },
    onMutate: () => client.cancelQueries({ queryKey: KEY }),
    onSuccess: (_data, saved) =>
      client.setQueryData<Account[]>(KEY, (rows) => {
        if (!rows) return rows;
        const old = rows.find((row) => row.id === saved.id);
        return old
          ? rows.map((row) => (row.id === saved.id ? { ...row, ...saved } : row))
          : [...rows, { ...saved, is_default: false }];
      }),
    onSettled: () => client.invalidateQueries({ queryKey: KEY }),
  });
}

/** Soft delete. Its entries then count under the default; the database keeps the default. */
export function useRemoveAccount() {
  const client = useQueryClient();
  return useMutation({
    ...WRITE,
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('accounts')
        .update({ deleted_at: new Date().toISOString() })
        .eq('id', id)
        .select('id')
        .single();
      if (error) throw error;
    },
    onMutate: () => client.cancelQueries({ queryKey: KEY }),
    onSuccess: (_data, id) =>
      client.setQueryData<Account[]>(KEY, (rows) => rows?.filter((row) => row.id !== id)),
    onSettled: () => client.invalidateQueries({ queryKey: KEY }),
  });
}
