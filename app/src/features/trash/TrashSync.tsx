/**
 * As the app opens signed in, asks the database to remove this user's rows deleted more than 30
 * days ago. It draws nothing, and a failure is left for the next opening.
 */
import { useEffect } from 'react';

import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

async function purge() {
  try {
    await supabase.rpc('purge_deleted');
  } catch {
    // Offline, or the database is older than the app: nothing is lost by waiting.
  }
}

export function TrashSync() {
  const { status } = useAuth();
  useEffect(() => {
    if (status === 'signedIn') void purge();
  }, [status]);
  return null;
}
