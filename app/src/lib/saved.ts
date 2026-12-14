/**
 * A short list of things saved on this phone only, newest first. What is read back is checked like
 * any other untrusted input.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

const MOST = 100;

type Options<T> = {
  key: string;
  /** Null for an entry that cannot be read. */
  parse: (raw: unknown) => T | null;
  idOf: (item: T) => string;
};

export function createSavedList<T>({ key, parse, idOf }: Options<T>) {
  const none: T[] = [];
  /** null until the stored list has been read. */
  let saved: T[] | null = null;
  let loading = false;
  const listeners = new Set<() => void>();

  const set = (next: T[]) => {
    saved = next;
    listeners.forEach((listener) => listener());
  };

  const parseAll = (raw: string | null): T[] => {
    try {
      const list: unknown = JSON.parse(raw ?? '[]');
      if (!Array.isArray(list)) return [];
      return list.flatMap((entry) => parse(entry) ?? []);
    } catch {
      return [];
    }
  };

  const load = () => {
    if (saved !== null || loading) return;
    loading = true;
    AsyncStorage.getItem(key)
      .then(parseAll, () => [] as T[])
      .then((stored) => {
        // Something saved while the read was on its way stays.
        const fresh = saved ?? [];
        const ids = new Set(fresh.map(idOf));
        set([...fresh, ...stored.filter((one) => !ids.has(idOf(one)))]);
        loading = false;
      });
  };

  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    load();
    return () => void listeners.delete(listener);
  };

  const read = () => saved ?? none;

  return {
    useList: () => useSyncExternalStore(subscribe, read),
    toggle(item: T): void {
      const now = read();
      const id = idOf(item);
      const next = now.some((one) => idOf(one) === id)
        ? now.filter((one) => idOf(one) !== id)
        : [item, ...now].slice(0, MOST);
      set(next);
      // Not kept if the write fails; the screen still does what was asked.
      AsyncStorage.setItem(key, JSON.stringify(next)).catch(() => {});
    },
    /** For tests: as after a fresh start of the app. */
    forget(): void {
      saved = null;
      loading = false;
    },
  };
}
