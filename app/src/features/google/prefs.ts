/** The two Google switches, kept on the phone. Mail is off until the user turns it on. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export type GooglePrefs = { mailSuggestions: boolean; calendarBriefing: boolean };

export const DEFAULT_GOOGLE_PREFS: GooglePrefs = { mailSuggestions: false, calendarBriefing: true };
const STORE_KEY = 'google-prefs';
export const GOOGLE_PREFS_KEY = ['google-prefs'] as const;

export async function readGooglePrefs(): Promise<GooglePrefs> {
  try {
    const raw = JSON.parse((await AsyncStorage.getItem(STORE_KEY)) ?? '{}') as Partial<GooglePrefs>;
    return {
      mailSuggestions: raw.mailSuggestions === true,
      calendarBriefing: raw.calendarBriefing !== false,
    };
  } catch {
    return DEFAULT_GOOGLE_PREFS;
  }
}

export const useGooglePrefs = () =>
  useQuery({ queryKey: GOOGLE_PREFS_KEY, queryFn: readGooglePrefs, staleTime: Number.POSITIVE_INFINITY });

export function useSaveGooglePrefs() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (patch: Partial<GooglePrefs>) => {
      const next = { ...(await readGooglePrefs()), ...patch };
      await AsyncStorage.setItem(STORE_KEY, JSON.stringify(next));
      return next;
    },
    onSuccess: (next) => client.setQueryData(GOOGLE_PREFS_KEY, next),
  });
}
