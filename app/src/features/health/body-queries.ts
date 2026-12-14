/**
 * The health profile, weight and workouts. The daily targets stay in `user_settings`, which Home and
 * the briefing already read: saving a profile or a weight writes the computed targets there.
 */
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';

import { todayIST } from '@/lib/dates';
import { planFor, type Profile } from '@/lib/nutrition';
import { supabase } from '@/lib/supabase';
import { useToday } from '@/lib/useToday';

import { DEFAULT_GOALS, type Goals, type MealLog, type WaterLog } from './logic';
import { rangeOf, type Weigh, type Workout } from './stats';
import { validateProfile } from './validators';

const PROFILE_KEY = ['health_profiles'] as const;
const PROFILE_COLUMNS = 'sex, birth_year, height_cm, weight_kg, activity, goal, kcal_override';
const WEIGHT_COLUMNS = 'id, kg, logged_on, created_at';
const WORKOUT_COLUMNS = 'id, kind, minutes, kcal_burned, logged_on, created_at';
const MEAL_COLUMNS = 'id, description, calories, estimated, logged_at, protein_g, carbs_g, fat_g, fibre_g';

async function fetchProfile(): Promise<Profile | null> {
  const { data, error } = await supabase
    .from('health_profiles')
    .select(PROFILE_COLUMNS)
    .is('deleted_at', null)
    .maybeSingle();
  if (error) throw error;
  return validateProfile(data);
}

/** Null when none has been set up. */
export function useProfile() {
  return useQuery({ queryKey: PROFILE_KEY, queryFn: fetchProfile });
}

async function writeProfile(profile: Profile) {
  const { error } = await supabase
    .from('health_profiles')
    .upsert({ ...profile, deleted_at: null }, { onConflict: 'user_id' })
    .select('user_id')
    .single();
  if (error) throw error;
}

/**
 * Writes the profile's targets where the rest of the app reads them. A water goal typed by hand
 * (neither the default nor what the old profile gave) is left alone.
 */
async function syncGoals(userId: string, profile: Profile, previous: Profile | null) {
  const { data, error } = await supabase.from('user_settings').select('water_goal_ml, calorie_goal').maybeSingle();
  if (error || !data) throw error ?? new Error('no settings row');
  const current = data as Goals;
  const today = todayIST();
  const plan = planFor(profile, today);
  const ours =
    current.water_goal_ml === DEFAULT_GOALS.water_goal_ml ||
    (previous !== null && current.water_goal_ml === planFor(previous, today).waterMl);
  const saved = await supabase
    .from('user_settings')
    .update({ calorie_goal: plan.kcal, water_goal_ml: ours ? plan.waterMl : current.water_goal_ml })
    .eq('user_id', userId)
    .select('water_goal_ml, calorie_goal')
    .single();
  if (saved.error) throw saved.error;
}

const reloadTargets = (client: QueryClient) =>
  Promise.all([
    client.invalidateQueries({ queryKey: PROFILE_KEY }),
    client.invalidateQueries({ queryKey: ['user_settings'] }),
  ]);

export function useSaveProfile() {
  const client = useQueryClient();
  return useMutation({
    mutationKey: PROFILE_KEY,
    scope: { id: 'health_profiles' },
    mutationFn: async ({ userId, profile, previous }: { userId: string; profile: Profile; previous: Profile | null }) => {
      await writeProfile(profile);
      await syncGoals(userId, profile, previous);
    },
    onSettled: () => reloadTargets(client),
  });
}

/** Every weight ever logged, newest first: the trend also needs the first one. */
async function fetchWeights(): Promise<Weigh[]> {
  const { data, error } = await supabase
    .from('weight_logs')
    .select(WEIGHT_COLUMNS)
    .is('deleted_at', null)
    .order('logged_on', { ascending: false })
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data as unknown as Weigh[]).map((row) => ({ ...row, kg: Number(row.kg) }));
}

export function useWeights() {
  return useQuery({ queryKey: ['weight_logs'], queryFn: fetchWeights });
}

/** The profile's weight follows the latest logged one. */
async function followLatestWeight(userId: string) {
  const [latest] = await fetchWeights();
  if (!latest) return;
  const profile = await fetchProfile();
  if (!profile || profile.weight_kg === latest.kg) return;
  const next = { ...profile, weight_kg: latest.kg };
  await writeProfile(next);
  await syncGoals(userId, next, profile);
}

export function useLogWeight() {
  const client = useQueryClient();
  return useMutation({
    mutationKey: ['weight_logs'],
    scope: { id: 'weight_logs' },
    mutationFn: async ({ userId, id, kg, note }: { userId: string; id: string; kg: number; note: string }) => {
      const { error } = await supabase
        .from('weight_logs')
        .upsert({ id, kg, logged_on: todayIST(), note: note || null }, { onConflict: 'id' })
        .select('id')
        .single();
      if (error) throw error;
      await followLatestWeight(userId);
    },
    onSettled: () =>
      Promise.all([client.invalidateQueries({ queryKey: ['weight_logs'] }), reloadTargets(client)]),
  });
}

async function setDeleted(table: 'weight_logs' | 'workout_logs', id: string, deleted: boolean) {
  // Asking for the row back makes "nothing was updated" an error, not a silent success.
  const { error } = await supabase
    .from(table)
    .update({ deleted_at: deleted ? new Date().toISOString() : null })
    .eq('id', id)
    .select('id')
    .single();
  if (error) throw error;
}

/** Soft delete, or (with `deleted: false`) the Undo of one. */
export function useRemoveWeight() {
  const client = useQueryClient();
  return useMutation({
    mutationKey: ['weight_logs'],
    scope: { id: 'weight_logs' },
    mutationFn: async ({ userId, id, deleted }: { userId: string; id: string; deleted: boolean }) => {
      await setDeleted('weight_logs', id, deleted);
      await followLatestWeight(userId);
    },
    onSettled: () =>
      Promise.all([client.invalidateQueries({ queryKey: ['weight_logs'] }), reloadTargets(client)]),
  });
}

/** Workouts from this India day on, newest first. */
export function useWorkouts(from: string) {
  return useQuery({
    queryKey: ['workout_logs', from],
    queryFn: async (): Promise<Workout[]> => {
      const { data, error } = await supabase
        .from('workout_logs')
        .select(WORKOUT_COLUMNS)
        .is('deleted_at', null)
        .gte('logged_on', from)
        .order('logged_on', { ascending: false })
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data as unknown as Workout[];
    },
  });
}

export type NewWorkout = Pick<Workout, 'id' | 'kind' | 'minutes' | 'kcal_burned'>;

export function useAddWorkout() {
  const client = useQueryClient();
  return useMutation({
    mutationKey: ['workout_logs'],
    scope: { id: 'workout_logs' },
    mutationFn: async (input: NewWorkout) => {
      const { error } = await supabase
        .from('workout_logs')
        .upsert({ ...input, logged_on: todayIST() }, { onConflict: 'id' })
        .select('id')
        .single();
      if (error) throw error;
    },
    onSettled: () => client.invalidateQueries({ queryKey: ['workout_logs'] }),
  });
}

export function useRemoveWorkout() {
  const client = useQueryClient();
  return useMutation({
    mutationKey: ['workout_logs'],
    scope: { id: 'workout_logs' },
    mutationFn: ({ id, deleted }: { id: string; deleted: boolean }) => setDeleted('workout_logs', id, deleted),
    onSettled: () => client.invalidateQueries({ queryKey: ['workout_logs'] }),
  });
}

async function fetchRange<T>(table: 'meal_logs' | 'water_logs', columns: string, days: string[]): Promise<T[]> {
  const { from, to } = rangeOf(days);
  const { data, error } = await supabase
    .from(table)
    .select(columns)
    .is('deleted_at', null)
    .gte('logged_at', from)
    .lt('logged_at', to)
    .order('logged_at', { ascending: false });
  if (error) throw error;
  return data as unknown as T[];
}

/** The meals of a run of days. Its key starts with the table, so a save reloads it too. */
export function useMealRange(days: string[]) {
  return useQuery({
    queryKey: ['meal_logs', 'range', days[0], days[days.length - 1]],
    queryFn: () => fetchRange<MealLog>('meal_logs', MEAL_COLUMNS, days),
  });
}

export function useWaterRange(days: string[]) {
  return useQuery({
    queryKey: ['water_logs', 'range', days[0], days[days.length - 1]],
    queryFn: () => fetchRange<WaterLog>('water_logs', 'id, ml, logged_at', days),
  });
}

/** The plan from the profile, or null without one. Targets themselves come from the goals. */
export function usePlan() {
  const today = useToday();
  const profile = useProfile();
  return { profile, plan: profile.data ? planFor(profile.data, today) : null };
}
