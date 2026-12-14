/**
 * The Google sign-in library, loaded only where its native part exists. In Expo Go (or a build
 * without it) this gives null instead of crashing on import, and the app says "Ye APK mein chalega".
 */
import Constants, { ExecutionEnvironment } from 'expo-constants';

type Library = typeof import('@react-native-google-signin/google-signin');

let loaded: Library | null | undefined;

export function googleLibrary(): Library | null {
  if (loaded !== undefined) return loaded;
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) {
    loaded = null;
    return loaded;
  }
  try {
    // Throws when the native module is missing.
    loaded = require('@react-native-google-signin/google-signin') as Library;
  } catch {
    loaded = null;
  }
  return loaded;
}

/** For tests only. */
export function resetGoogleLibrary(): void {
  loaded = undefined;
}
