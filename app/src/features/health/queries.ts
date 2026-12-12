import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';

import { istDayRange, todayIST } from '@/lib/dates';
import { supabase } from '@/lib/supabase';

import { newestFirst, type Goals, type MealLog, type WaterLog } from './logic';
import type { SavedItem } from './meal';

type Table = 'water_logs' | 'meal_logs';

/** The id is chosen on the phone before the first attempt, so a retry cannot save twice. */
export type NewWater = Pick<WaterLog, 'id' | 'ml'>;
export type NewMeal = Pick<MealLog, 'id' | 'description' | 'calories' | 'estimated'> & {
  /** Grams and source per item; left out for calories typed by hand. */
  items?: SavedItem[];
};

const COLUMNS: Record<Table, string> = {
  water_logs: 'id, ml, logged_at',
  meal_logs: 'id, description, calories, estimated, logged_at',
};
const write = (table: Table) => ({ mutationKey: [table], scope: { id: table } });

/** The rows logged on one IST day, newest first. */
async function fetchDay<T>(table: Table, day: string): Promise<T[]> {
  const { from, to } = istDayRange(day);
  const { data, error } = await supabase
    .from(table)
    .select(COLUMNS[table])
    .is('deleted_at', null)
    .gte('logged_at', from)
    .lt('logged_at', to)
    .order('logged_at', { ascending: false });
  if (error) throw error;
  return data as T[];
}

export function useWaterLogs(day: string) {
  return useQuery({
    queryKey: ['water_logs', day],
    queryFn: () => fetchDay<WaterLog>('water_logs', day),
  });
}

export function useMealLogs(day: string) {
  return useQuery({
    queryKey: ['meal_logs', day],
    queryFn: () => fetchDay<MealLog>('meal_logs', day),
  });
}

const GOALS_KEY = ['user_settings', 'goals'] as const;

export function useGoals() {
  return useQuery({
    queryKey: GOALS_KEY,
    queryFn: async (): Promise<Goals> => {
      // RLS limits this to the signed-in user's own row.
      const { data, error } = await supabase
        .from('user_settings')
        .select('water_goal_ml, calorie_goal')
        .maybeSingle();
      if (error || !data) throw error ?? new Error('no settings row');
      return data as Goals;
    },
  });
}

/** Changes the signed-in user's daily goals. */
export function useSaveGoals() {
  const client = useQueryClient();
  return useMutation({
    mutationKey: ['user_settings'],
    scope: { id: 'user_settings' },
    mutationFn: async ({ userId, goals }: { userId: string; goals: Goals }) => {
      const { data, error } = await supabase
        .from('user_settings')
        .update(goals)
        .eq('user_id', userId)
        .select('water_goal_ml, calorie_goal')
        .single();
      if (error) throw error;
      return data as Goals;
    },
    onMutate: () => client.cancelQueries({ queryKey: GOALS_KEY }),
    onSuccess: (saved) => client.setQueryData(GOALS_KEY, saved),
  });
}

// Reload from the server after the last pending write; earlier ones would bring back old rows.
function reloadWhenIdle(client: QueryClient, table: Table) {
  if (client.isMutating({ mutationKey: [table] }) === 1) {
    void client.invalidateQueries({ queryKey: [table] });
  }
}

/** Puts a row into the cached list of its day, if that list has been loaded. */
function put<T extends { id: string; logged_at: string }>(client: QueryClient, table: Table, row: T) {
  client.setQueryData<T[]>(
    [table, todayIST(new Date(row.logged_at))],
    (rows) => rows && newestFirst([row, ...rows.filter((r) => r.id !== row.id)]),
  );
}

/** The server's answer to a column it does not have yet: the migration for it is not applied. */
const lacksItems = (error: { code?: string; message?: string }) =>
  (error.code === 'PGRST204' || error.code === '42703') && /\bitems\b/.test(error.message ?? '');

function useAdd<N extends { id: string }, T extends { id: string; logged_at: string }>(
  table: Table,
) {
  const client = useQueryClient();
  return useMutation({
    ...write(table),
    // `logged_at` is left to the database, so a retry does not move the entry.
    mutationFn: async (input: N): Promise<T> => {
      const upsert = (row: object) =>
        supabase.from(table).upsert(row, { onConflict: 'id' }).select(COLUMNS[table]).single();
      let { data, error } = await upsert(input);
      // The meal itself matters more than its breakdown, so it is saved without one.
      if (error && 'items' in input && lacksItems(error)) {
        const { items: _items, ...rest } = input as N & { items?: unknown };
        ({ data, error } = await upsert(rest));
      }
      if (error) throw error;
      return data as unknown as T;
    },
    onMutate: () => client.cancelQueries({ queryKey: [table] }),
    onSuccess: (saved) => put(client, table, saved),
    onSettled: () => reloadWhenIdle(client, table),
  });
}

export function useAddWater() {
  return useAdd<NewWater, WaterLog>('water_logs');
}

export function useAddMeal() {
  return useAdd<NewMeal, MealLog>('meal_logs');
}

type Patch<T> = { id: string; patch: Partial<Omit<T, 'id'>> };

/** Changes a saved entry in place. */
function useUpdate<T extends { id: string; logged_at: string }>(table: Table) {
  const client = useQueryClient();
  return useMutation({
    ...write(table),
    mutationFn: async ({ id, patch }: Patch<T>): Promise<T> => {
      const { data, error } = await supabase
        .from(table)
        .update(patch as Record<string, unknown>)
        .eq('id', id)
        .is('deleted_at', null)
        .select(COLUMNS[table])
        .single();
      if (error) throw error;
      return data as unknown as T;
    },
    onMutate: () => client.cancelQueries({ queryKey: [table] }),
    onSuccess: (saved) => put(client, table, saved),
    onSettled: () => reloadWhenIdle(client, table),
  });
}

export function useUpdateWater() {
  return useUpdate<WaterLog>('water_logs');
}

export function useUpdateMeal() {
  return useUpdate<MealLog>('meal_logs');
}

/** Soft delete: the row stays in the database with `deleted_at` set. */
function useRemove<T extends { id: string; logged_at: string }>(table: Table) {
  const client = useQueryClient();
  return useMutation({
    ...write(table),
    mutationFn: async (row: T) => {
      // Asking for the row back makes "nothing was updated" an error, not a silent success.
      const { error } = await supabase
        .from(table)
        .update({ deleted_at: new Date().toISOString() })
        .eq('id', row.id)
        .select('id')
        .single();
      if (error) throw error;
    },
    onMutate: async (row) => {
      await client.cancelQueries({ queryKey: [table] });
      client.setQueriesData<T[]>({ queryKey: [table] }, (rows) =>
        rows?.filter((r) => r.id !== row.id),
      );
    },
    onError: (_error, row) => put(client, table, row),
    onSettled: () => reloadWhenIdle(client, table),
  });
}

export function useDeleteWater() {
  return useRemove<WaterLog>('water_logs');
}

export function useDeleteMeal() {
  return useRemove<MealLog>('meal_logs');
}
