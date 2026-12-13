import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { useAuth } from '@/lib/auth';
import { istDayRange } from '@/lib/dates';
import { supabase } from '@/lib/supabase';

import { flush, settle } from './store';

const KEY = 'focus_sessions';

export type FocusSession = { id: string; minutes: number; started_at: string };

/** The sessions started on or after this India date. */
export function useFocusSessions(since: string) {
  return useQuery({
    queryKey: [KEY, since],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('focus_sessions')
        .select('id, minutes, started_at')
        .is('deleted_at', null)
        .gte('started_at', istDayRange(since).from)
        .order('started_at');
      if (error) throw error;
      return data as FocusSession[];
    },
  });
}

/** Finishes a timer whose time is up and saves what is waiting. */
export function useFinish() {
  const client = useQueryClient();
  const userId = useAuth().session?.user.id;
  return useCallback(async () => {
    if (!userId) return;
    await settle();
    if ((await flush(userId)) > 0) await client.invalidateQueries({ queryKey: [KEY] });
  }, [client, userId]);
}
