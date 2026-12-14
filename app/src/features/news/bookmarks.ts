/** Saved stories, kept on this phone only. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import { SavedStory, tidy, type Story } from './validators';

const KEY = 'news-bookmarks';
const MOST = 100;
const NONE: Story[] = [];

/** null until the stored list has been read. */
let saved: Story[] | null = null;
let loading = false;
const listeners = new Set<() => void>();

function set(next: Story[]) {
  saved = next;
  listeners.forEach((listener) => listener());
}

function parse(raw: string | null): Story[] {
  try {
    const list: unknown = JSON.parse(raw ?? '[]');
    if (!Array.isArray(list)) return [];
    return list.flatMap((entry) => {
      const parsed = SavedStory.safeParse(entry);
      return parsed.success ? [tidy(parsed.data)] : [];
    });
  } catch {
    return [];
  }
}

function load() {
  if (saved !== null || loading) return;
  loading = true;
  AsyncStorage.getItem(KEY)
    .then(parse, () => [])
    // A story saved while the read was on its way stays.
    .then((stored) => set([...(saved ?? []), ...stored.filter((one) => !saved?.some((kept) => kept.link === one.link))]))
    .finally(() => {
      loading = false;
    });
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  load();
  return () => void listeners.delete(listener);
};

const read = () => saved ?? NONE;

export function toggleBookmark(story: Story): void {
  const now = read();
  const next = now.some((one) => one.link === story.link)
    ? now.filter((one) => one.link !== story.link)
    : [story, ...now].slice(0, MOST);
  set(next);
  // Not kept if the write fails; the screen still does what was asked.
  AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
}

export const useBookmarks = () => useSyncExternalStore(subscribe, read);

/** For tests: as after a fresh start of the app. */
export function forgetBookmarks(): void {
  saved = null;
  loading = false;
}
