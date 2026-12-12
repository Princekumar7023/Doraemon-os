import { createClient } from '@supabase/supabase-js';

import { secureStorage } from './secure-storage';

export const AUTH_STORAGE_KEY = 'doraemon-auth';

// Expo inlines these at build time, so each must be written out in full. Both are public values.
const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() ?? '';
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? '';

/** False in a build made without the two values; the sign-in screen says so. */
export const isSupabaseConfigured = /^https?:\/\/\S+$/.test(url) && anonKey !== '';

// createClient throws on a missing URL, which would close the app before it can show anything.
export const supabase = createClient(
  isSupabaseConfigured ? url : 'https://not-configured.invalid',
  isSupabaseConfigured ? anonKey : 'not-configured',
  {
    auth: {
      storage: {
        getItem: secureStorage.get,
        setItem: secureStorage.set,
        removeItem: secureStorage.remove,
      },
      storageKey: AUTH_STORAGE_KEY,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  },
);
