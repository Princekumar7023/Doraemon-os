/** The account the last entry was saved to, kept on this phone: the add form starts there. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

const KEY = 'last-account';

let last: string | null = null;
let chosen = false;
const listeners = new Set<() => void>();

function set(id: string | null) {
  last = id;
  listeners.forEach((listener) => listener());
}

// A choice made while the read is still on its way wins over what it brings back.
AsyncStorage.getItem(KEY).then(
  (stored) => {
    if (!chosen) set(stored);
  },
  () => {},
);

export function rememberAccount(id: string): void {
  chosen = true;
  set(id);
  // Not kept if the write fails; the next entry starts from the default.
  AsyncStorage.setItem(KEY, id).catch(() => {});
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const useLastAccount = () => useSyncExternalStore(subscribe, () => last);
