/** The reminder settings, kept on the user's `user_settings` row like the other settings. */
import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { queryClient } from '@/lib/queryClient';
import { supabase } from '@/lib/supabase';

export type ReminderPrefs = {
  task_reminders: boolean;
  briefing_reminder: boolean;
  water_reminders: boolean;
  budget_alerts: boolean;
  /** HH:mm in India. */
  briefing_time: string;
};

const KEY = ['user_settings', 'reminders'] as const;
const COLUMNS = 'task_reminders, briefing_reminder, water_reminders, budget_alerts, briefing_time';

const reminderPrefsQuery = queryOptions({
  queryKey: KEY,
  queryFn: async (): Promise<ReminderPrefs> => {
    // RLS limits this to the signed-in user's own row.
    const { data, error } = await supabase.from('user_settings').select(COLUMNS).maybeSingle();
    if (error || !data) throw error ?? new Error('no settings row');
    return data as ReminderPrefs;
  },
});

export const useReminderPrefs = () => useQuery(reminderPrefsQuery);

/** For code outside a screen: what is already loaded, or else a fetch. */
export const loadReminderPrefs = () => queryClient.ensureQueryData(reminderPrefsQuery);

/** Changes some of the settings. The new value shows at once and is put back if the save fails. */
export function useSaveReminderPrefs() {
  const client = useQueryClient();
  const merge = (patch: Partial<ReminderPrefs>) =>
    client.setQueryData<ReminderPrefs>(KEY, (prefs) => prefs && { ...prefs, ...patch });

  return useMutation({
    mutationKey: KEY,
    // The same queue as the goals: one writer at a time for the row.
    scope: { id: 'user_settings' },
    mutationFn: async ({ userId, patch }: { userId: string; patch: Partial<ReminderPrefs> }) => {
      const { error } = await supabase
        .from('user_settings')
        .update(patch)
        .eq('user_id', userId)
        .select(COLUMNS)
        .single();
      if (error) throw error;
    },
    onMutate: async ({ patch }) => {
      await client.cancelQueries({ queryKey: KEY });
      const before = client.getQueryData<ReminderPrefs>(KEY);
      const previous = Object.fromEntries(
        Object.keys(patch).map((key) => [key, before?.[key as keyof ReminderPrefs]]),
      ) as Partial<ReminderPrefs>;
      merge(patch);
      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context) merge(context.previous);
    },
    // Reload after the last pending save only; an earlier answer would undo a later choice.
    onSettled: () => {
      if (client.isMutating({ mutationKey: KEY }) === 1) {
        void client.invalidateQueries({ queryKey: KEY });
      }
    },
  });
}
