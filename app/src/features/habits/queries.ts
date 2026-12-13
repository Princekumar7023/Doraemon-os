import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

import type { Habit, HabitLog } from './logic';

const HABITS_KEY = ['habits'] as const;
const LOGS_KEY = ['habit_logs'] as const;
const COLUMNS = 'id, name, icon, remind_time, archived_at, created_at';
const PAGE = 1000;

async function fetchHabits(): Promise<Habit[]> {
  const { data, error } = await supabase
    .from('habits')
    .select(COLUMNS)
    .is('deleted_at', null)
    .order('created_at');
  if (error) throw error;
  return data as Habit[];
}

/** Every ticked day, page by page: streaks and totals need them all. */
async function fetchLogs(): Promise<HabitLog[]> {
  const all: HabitLog[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('habit_logs')
      .select('habit_id, day')
      .is('deleted_at', null)
      .order('day', { ascending: false })
      .order('habit_id')
      .range(from, from + PAGE - 1);
    if (error) throw error;
    all.push(...(data as HabitLog[]));
    if (data.length < PAGE) return all;
  }
}

export const useHabits = () => useQuery({ queryKey: HABITS_KEY, queryFn: fetchHabits });
export const useHabitLogs = () => useQuery({ queryKey: LOGS_KEY, queryFn: fetchLogs });

export type HabitInput = Pick<Habit, 'id' | 'name' | 'icon' | 'remind_time'>;

export function useSaveHabit() {
  const client = useQueryClient();
  return useMutation({
    mutationKey: HABITS_KEY,
    scope: { id: 'habits' },
    // The id is chosen on the phone, so a retry cannot make a second habit.
    mutationFn: async ({ id, name, icon, remind_time }: HabitInput) => {
      const { error } = await supabase
        .from('habits')
        .upsert({ id, name: name.trim(), icon, remind_time }, { onConflict: 'id' })
        .select('id')
        .single();
      if (error) throw error;
    },
    onSettled: () => client.invalidateQueries({ queryKey: HABITS_KEY }),
  });
}

export function useArchiveHabit() {
  const client = useQueryClient();
  return useMutation({
    mutationKey: HABITS_KEY,
    scope: { id: 'habits' },
    mutationFn: async ({ id, archived }: { id: string; archived: boolean }) => {
      const { error } = await supabase
        .from('habits')
        .update({ archived_at: archived ? new Date().toISOString() : null })
        .eq('id', id)
        .select('id')
        .single();
      if (error) throw error;
    },
    onSettled: () => client.invalidateQueries({ queryKey: HABITS_KEY }),
  });
}

export type Tick = { habitId: string; day: string; done: boolean };

/** Ticks or unticks a day. It says which, so two quick taps cannot cross over. */
export function useTick() {
  const client = useQueryClient();
  const set = ({ habitId, day, done }: Tick) =>
    client.setQueryData<HabitLog[]>(LOGS_KEY, (logs) => {
      if (!logs) return logs;
      const others = logs.filter((log) => log.habit_id !== habitId || log.day !== day);
      return done ? [...others, { habit_id: habitId, day }] : others;
    });

  return useMutation({
    mutationKey: LOGS_KEY,
    scope: { id: 'habit_logs' },
    mutationFn: async ({ habitId, day, done }: Tick) => {
      // One row per habit and day: ticking again revives it rather than adding another.
      const { error } = done
        ? await supabase
            .from('habit_logs')
            .upsert({ habit_id: habitId, day, deleted_at: null }, { onConflict: 'habit_id,day' })
        : await supabase
            .from('habit_logs')
            .update({ deleted_at: new Date().toISOString() })
            .eq('habit_id', habitId)
            .eq('day', day);
      if (error) throw error;
    },
    onMutate: async (tick) => {
      await client.cancelQueries({ queryKey: LOGS_KEY });
      set(tick);
    },
    onError: (_error, tick) => void set({ ...tick, done: !tick.done }),
    onSettled: () => {
      if (client.isMutating({ mutationKey: LOGS_KEY }) === 1) {
        void client.invalidateQueries({ queryKey: LOGS_KEY });
      }
    },
  });
}
