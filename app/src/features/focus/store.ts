/**
 * The timer kept on the phone, and finished sessions waiting to be saved. Every change runs one at
 * a time, so the screen and the app-wide sync cannot both finish the same timer.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { z } from 'zod';

import { supabase } from '@/lib/supabase';

import { isOver, sessionOf, sessionSchema, timerSchema, type PendingSession, type Timer } from './logic';

const TIMER = 'focus.timer';
const PENDING = 'focus.pending';

let tail: Promise<unknown> = Promise.resolve();
function inOrder<T>(job: () => Promise<T>): Promise<T> {
  const run = tail.then(job);
  tail = run.catch(() => {});
  return run;
}

const listeners = new Set<() => void>();
/** Told whenever the timer or the waiting sessions change. */
export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
const emit = () => listeners.forEach((listener) => listener());

/** Null for nothing stored, and for something that is not what was stored. */
async function read<T>(key: string, schema: z.ZodType<T>): Promise<T | null> {
  try {
    const parsed = schema.safeParse(JSON.parse((await AsyncStorage.getItem(key)) ?? 'null'));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

const readTimer = () => read(TIMER, timerSchema);
const readPending = async () => (await read(PENDING, z.array(sessionSchema))) ?? [];
const writePending = (sessions: PendingSession[]) => AsyncStorage.setItem(PENDING, JSON.stringify(sessions));

export const loadTimer = () => inOrder(readTimer);
export const pendingCount = () => inOrder(async () => (await readPending()).length);

export function saveTimer(timer: Timer | null): Promise<void> {
  return inOrder(async () => {
    if (timer) await AsyncStorage.setItem(TIMER, JSON.stringify(timer));
    else await AsyncStorage.removeItem(TIMER);
    emit();
  });
}

/** A timer whose time is up becomes a session waiting to be saved. True when one did. */
export function settle(): Promise<boolean> {
  return inOrder(async () => {
    const timer = await readTimer();
    if (!timer || !isOver(timer, Date.now())) return false;
    const pending = await readPending();
    if (!pending.some((session) => session.id === timer.id)) {
      // Kept before the timer is dropped: being stopped in between loses nothing.
      await writePending([...pending, sessionOf(timer)]);
    }
    await AsyncStorage.removeItem(TIMER);
    emit();
    return true;
  });
}

async function save({ user_id: _owner, ...row }: PendingSession) {
  // Already there (an earlier try that lost its answer) is left as it is.
  const write = (values: typeof row) =>
    supabase.from('focus_sessions').upsert(values, { onConflict: 'id', ignoreDuplicates: true });
  const { error } = await write(row);
  // The task it was for has been removed for good: the time still counts.
  if (error?.code === '23503') return (await write({ ...row, task_id: null })).error;
  return error;
}

// Saving has a queue of its own: offline a request can take long, and reading or changing the
// timer must never wait for it.
let sending: Promise<unknown> = Promise.resolve();

/** Saves this user's waiting sessions; what cannot be saved now waits. Returns how many went. */
export function flush(userId: string): Promise<number> {
  const run = sending.then(async () => {
    let saved = 0;
    for (const session of await inOrder(readPending)) {
      if (session.user_id !== userId) continue;
      try {
        if (await save(session)) continue;
      } catch {
        continue;
      }
      await inOrder(async () =>
        writePending((await readPending()).filter((other) => other.id !== session.id)),
      );
      saved += 1;
    }
    if (saved > 0) emit();
    return saved;
  });
  sending = run.catch(() => {});
  return run;
}

/** On sign-out. */
export function clearFocus(): Promise<void> {
  return inOrder(async () => {
    await AsyncStorage.removeItem(TIMER);
    await AsyncStorage.removeItem(PENDING);
    emit();
  });
}
