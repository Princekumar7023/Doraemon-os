/**
 * As the app opens or comes back, records a focus session that ended while it was away, and sends
 * any that could not be saved before. It draws nothing.
 */
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { useAuth } from '@/lib/auth';

import { useFinish } from './queries';
import { clearFocus } from './store';

export function FocusSync() {
  const { status } = useAuth();
  const finish = useFinish();

  useEffect(() => {
    if (status === 'signedOut') void clearFocus().catch(() => {});
  }, [status]);

  useEffect(() => {
    if (status !== 'signedIn') return;
    const run = () => void finish().catch(() => {});
    run();
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') run();
    });
    return () => listener.remove();
  }, [status, finish]);

  return null;
}
