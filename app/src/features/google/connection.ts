/**
 * The Google connection: read-only Gmail and Calendar, from the phone.
 *
 * The access token is asked for on the phone when it is needed and kept in memory only: it is
 * never saved, never sent to our server and never given to the AI. A revoked or expired login is a
 * calm state ("Google se dobara jodo"), never a crash; the rest of the app does not depend on it.
 */
import { useSyncExternalStore } from 'react';

import { googleLibrary } from './native';

export const GOOGLE_SCOPES = [
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/calendar.readonly',
] as const;

export type GoogleStatus = 'unknown' | 'unavailable' | 'disconnected' | 'connected' | 'expired';
export type GoogleState = { status: GoogleStatus; email: string | null };

const RESTORE_MS = 8000;

export const UNAVAILABLE_TEXT = 'Ye APK mein chalega. Expo Go mein Google sign-in nahi hota.';
export const EXPIRED_TEXT = 'Google se dobara jodo. Mail aur Calendar tab tak band hain; baaki app chal raha hai.';

// Worked out on first use: only an earlier connection waits ('unknown') for `restoreGoogle`.
let state: GoogleState | null = null;
const listeners = new Set<() => void>();
/** In memory only. */
let token: string | null = null;
let configured = false;

function set(next: GoogleState) {
  state = next;
  listeners.forEach((listener) => listener());
}

function initial(): GoogleState {
  const library = ready();
  if (!library) return { status: 'unavailable', email: null };
  try {
    return { status: library.GoogleSignin.hasPreviousSignIn() ? 'unknown' : 'disconnected', email: null };
  } catch {
    return { status: 'disconnected', email: null };
  }
}

export const googleState = (): GoogleState => {
  state ??= initial();
  return state;
};

export function useGoogle(): GoogleState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    googleState,
    googleState,
  );
}

function webClientId(): string | undefined {
  return process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || undefined;
}

/** The library, configured once; null where sign-in cannot work (Expo Go, no client id). */
function ready() {
  const library = googleLibrary();
  const clientId = webClientId();
  if (!library || !clientId) return null;
  if (!configured) {
    library.GoogleSignin.configure({ webClientId: clientId, scopes: [...GOOGLE_SCOPES], offlineAccess: false });
    configured = true;
  }
  return library;
}

const hasScopes = (scopes: string[] | undefined) => GOOGLE_SCOPES.every((scope) => scopes?.includes(scope));

/** On start: picks up an earlier connection without asking, if there is one. */
export async function restoreGoogle(): Promise<GoogleState> {
  const library = ready();
  if (!library) {
    set({ status: 'unavailable', email: null });
    return googleState();
  }
  try {
    if (!library.GoogleSignin.hasPreviousSignIn()) {
      set({ status: 'disconnected', email: null });
      return googleState();
    }
    // A restore that never answers must not hold up the briefing, which waits for it.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const result = await Promise.race([
      library.GoogleSignin.signInSilently(),
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error('restore timed out')), RESTORE_MS);
      }),
    ]).finally(() => clearTimeout(timer));
    if (result.type !== 'success') set({ status: 'expired', email: null });
    else if (!hasScopes(result.data.scopes)) set({ status: 'expired', email: result.data.user.email });
    else set({ status: 'connected', email: result.data.user.email });
  } catch {
    set({ status: 'expired', email: googleState().email });
  }
  return googleState();
}

export type ConnectResult = 'connected' | 'cancelled' | 'unavailable' | 'missing_scopes' | 'failed';

/** Asks the user to connect Google with the two read-only scopes. Never throws. */
export async function connectGoogle(): Promise<ConnectResult> {
  const library = ready();
  if (!library) {
    set({ status: 'unavailable', email: null });
    return 'unavailable';
  }
  try {
    await library.GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const result = await library.GoogleSignin.signIn();
    if (result.type !== 'success') return 'cancelled';
    let scopes = result.data.scopes;
    if (!hasScopes(scopes)) {
      const added = await library.GoogleSignin.addScopes({ scopes: [...GOOGLE_SCOPES] });
      scopes = added?.type === 'success' ? added.data.scopes : scopes;
    }
    if (!hasScopes(scopes)) {
      set({ status: 'expired', email: result.data.user.email });
      return 'missing_scopes';
    }
    token = null;
    set({ status: 'connected', email: result.data.user.email });
    return 'connected';
  } catch (error) {
    const code = (error as { code?: unknown } | null)?.code;
    if (code === library.statusCodes.SIGN_IN_CANCELLED) return 'cancelled';
    return 'failed';
  }
}

/** Disconnects and gives the access back to Google. Never throws. */
export async function disconnectGoogle(): Promise<void> {
  const library = ready();
  token = null;
  if (library) {
    await library.GoogleSignin.revokeAccess().catch(() => null);
    await library.GoogleSignin.signOut().catch(() => null);
  }
  set({ status: library ? 'disconnected' : 'unavailable', email: null });
}

/** Google refused the token: the user has to connect again. */
export class GoogleExpiredError extends Error {
  name = 'GoogleExpiredError';
  constructor() {
    super(EXPIRED_TEXT);
  }
}

/** Not connected (or not possible here): nothing was asked of Google. */
export class GoogleNotConnectedError extends Error {
  name = 'GoogleNotConnectedError';
}

async function accessToken(): Promise<string> {
  if (token) return token;
  const library = ready();
  if (!library || googleState().status !== 'connected') throw new GoogleNotConnectedError();
  try {
    token = (await library.GoogleSignin.getTokens()).accessToken;
  } catch {
    set({ status: 'expired', email: googleState().email });
    throw new GoogleExpiredError();
  }
  return token;
}

/**
 * A GET to a Google API with the in-memory token. A 401 gets one fresh token and one more try;
 * a second 401 (or a 403, scopes taken back) marks the connection expired.
 */
export async function googleGet(url: string): Promise<unknown> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const current = await accessToken();
    const res = await fetch(url, { headers: { Authorization: `Bearer ${current}`, Accept: 'application/json' } });
    if (res.ok) return res.json();
    if (res.status === 401 && attempt === 0) {
      token = null;
      await googleLibrary()?.GoogleSignin.clearCachedAccessToken(current).catch(() => null);
      continue;
    }
    if (res.status === 401 || res.status === 403) {
      token = null;
      set({ status: 'expired', email: googleState().email });
      throw new GoogleExpiredError();
    }
    throw new Error(`google ${res.status}`);
  }
  throw new GoogleExpiredError();
}

/** For tests only. */
export function resetGoogle(next: GoogleState | null = null): void {
  token = null;
  configured = false;
  state = next;
}
