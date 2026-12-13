/** The monthly budgets: one per category and one for the whole month. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

import type { Budget } from './logic';

const KEY = ['budgets'] as const;
const WRITE = { mutationKey: KEY, scope: { id: 'budgets' } };

async function fetchBudgets(): Promise<Budget[]> {
  const { data, error } = await supabase
    .from('budgets')
    .select('category, monthly_limit')
    .is('deleted_at', null);
  if (error) throw error;
  return (data as Budget[]).map(({ category, monthly_limit }) => ({
    category,
    monthly_limit: Number(monthly_limit),
  }));
}

export const useBudgets = () => useQuery({ queryKey: KEY, queryFn: fetchBudgets });

export const limitOf = (budgets: Budget[] | undefined, category: string): number | undefined =>
  budgets?.find((budget) => budget.category === category)?.monthly_limit;

/** Sets a budget, or brings a removed one back: one row per category, so a retry cannot add two. */
export function useSaveBudget() {
  const client = useQueryClient();
  return useMutation({
    ...WRITE,
    mutationFn: async ({ category, monthly_limit }: Budget) => {
      const { error } = await supabase
        .from('budgets')
        .upsert({ category, monthly_limit, deleted_at: null }, { onConflict: 'user_id,category' });
      if (error) throw error;
    },
    onMutate: () => client.cancelQueries({ queryKey: KEY }),
    onSuccess: (_data, saved) =>
      client.setQueryData<Budget[]>(KEY, (rows) =>
        rows ? [...rows.filter((row) => row.category !== saved.category), saved] : rows,
      ),
    onSettled: () => client.invalidateQueries({ queryKey: KEY }),
  });
}

/** Soft delete. */
export function useRemoveBudget() {
  const client = useQueryClient();
  return useMutation({
    ...WRITE,
    mutationFn: async (category: string) => {
      const { error } = await supabase
        .from('budgets')
        .update({ deleted_at: new Date().toISOString() })
        .eq('category', category)
        .select('category')
        .single();
      if (error) throw error;
    },
    onMutate: () => client.cancelQueries({ queryKey: KEY }),
    onSuccess: (_data, category) =>
      client.setQueryData<Budget[]>(KEY, (rows) => rows?.filter((row) => row.category !== category)),
    onSettled: () => client.invalidateQueries({ queryKey: KEY }),
  });
}
