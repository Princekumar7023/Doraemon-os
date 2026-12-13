/** The one savings goal. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

const KEY = ['savings_goals'] as const;
const WRITE = { mutationKey: KEY, scope: { id: 'savings_goals' } };

export type Goal = {
  id: string;
  name: string;
  target: number;
  saved: number;
  /** YYYY-MM-DD, or null for no date. */
  target_date: string | null;
};

async function fetchGoal(): Promise<Goal | null> {
  const { data, error } = await supabase
    .from('savings_goals')
    .select('id, name, target, saved, target_date')
    .is('deleted_at', null)
    .limit(1);
  if (error) throw error;
  const row = (data as Goal[])[0];
  return row ? { ...row, target: Number(row.target), saved: Number(row.saved) } : null;
}

export const useGoal = () => useQuery({ queryKey: KEY, queryFn: fetchGoal });

function useGoalWrite<T>(write: (values: T) => PromiseLike<{ error: unknown }>) {
  const client = useQueryClient();
  return useMutation({
    ...WRITE,
    mutationFn: async (values: T) => {
      const { error } = await write(values);
      if (error) throw error;
    },
    onMutate: () => client.cancelQueries({ queryKey: KEY }),
    // Waited for, so the screen the form closes to already shows the change.
    onSettled: () => client.invalidateQueries({ queryKey: KEY }),
  });
}

/** The id is made by the form, so saving again after a lost reply cannot make a second goal. */
export const useCreateGoal = () =>
  useGoalWrite((goal: Omit<Goal, 'saved'>) =>
    supabase.from('savings_goals').upsert({ ...goal, saved: 0 }, { onConflict: 'id' }),
  );

/**
 * Changes the goal. Adding money writes the new total rather than "add this much", so a retry
 * after a lost reply cannot count it twice.
 */
export const useUpdateGoal = () =>
  useGoalWrite(({ id, ...values }: Partial<Goal> & { id: string }) =>
    supabase.from('savings_goals').update(values).eq('id', id).select('id').single(),
  );

/** Soft delete. */
export const useRemoveGoal = () =>
  useGoalWrite((id: string) =>
    supabase
      .from('savings_goals')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', id)
      .select('id')
      .single(),
  );
