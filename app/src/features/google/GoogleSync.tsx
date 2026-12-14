/**
 * As the app opens or comes back: picks up an earlier Google connection, then, if "Mail se
 * suggestions" is on, reads new mail into suggestions (at most once per 30 minutes). It draws
 * nothing, and a failure here never reaches the rest of the app.
 */
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { SUGGESTIONS_KEY } from '@/features/suggestions/queries';
import { useAuth } from '@/lib/auth';
import { todayIST } from '@/lib/dates';

import { googleState, restoreGoogle } from './connection';
import { syncMail } from './gmail';
import { readGooglePrefs } from './prefs';

/** Reads new mail when connected and switched on. Never throws. */
export async function checkMail(): Promise<boolean> {
  try {
    if (googleState().status !== 'connected') return false;
    if (!(await readGooglePrefs()).mailSuggestions) return false;
    return (await syncMail(todayIST())) === 'done';
  } catch (error) {
    // An expired login is already shown by its banner; anything else waits for the next time.
    console.warn(`[doraemon] mail check failed (${(error as Error)?.name ?? 'unknown'})`);
    return false;
  }
}

export function GoogleSync() {
  const { status } = useAuth();
  const client = useQueryClient();

  useEffect(() => {
    if (status !== 'signedIn') return;
    let alive = true;
    const run = async () => {
      if (googleState().status === 'unknown') await restoreGoogle();
      if (alive && (await checkMail())) void client.invalidateQueries({ queryKey: SUGGESTIONS_KEY });
    };
    void run();
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') void run();
    });
    return () => {
      alive = false;
      listener.remove();
    };
  }, [status, client]);

  return null;
}
