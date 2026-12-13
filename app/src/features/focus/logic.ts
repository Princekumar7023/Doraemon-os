/**
 * The focus timer's arithmetic. Time left is always worked out from instants, never counted in
 * ticks, so it stays right while the app is in the background or closed.
 */
import { z } from 'zod';

import { todayIST } from '@/lib/dates';

export const PRESETS = [15, 25, 45] as const;
export const CUSTOM_MIN = 1;
export const CUSTOM_MAX = 180;
const MINUTE_MS = 60_000;

export const timerSchema = z.object({
  userId: z.string(),
  /** Chosen when it starts: the id of the row it becomes, so saving twice cannot double it. */
  id: z.string(),
  minutes: z.number().int().min(CUSTOM_MIN).max(CUSTOM_MAX),
  taskId: z.string().nullable(),
  startedAt: z.number(),
  /** While running; null while paused. */
  endsAt: z.number().nullable(),
  /** What was left when it was paused. */
  leftMs: z.number().min(0),
});
export type Timer = z.infer<typeof timerSchema>;

/** A finished one, waiting to be saved. */
export const sessionSchema = z.object({
  id: z.string(),
  user_id: z.string(),
  task_id: z.string().nullable(),
  minutes: z.number().int().positive(),
  started_at: z.string(),
});
export type PendingSession = z.infer<typeof sessionSchema>;

/** The custom box's figure; null when it is not a length that can be timed. */
export function customMinutes(text: string): number | null {
  const value = /^\d{1,3}$/.test(text.trim()) ? Number(text) : 0;
  return value >= CUSTOM_MIN && value <= CUSTOM_MAX ? value : null;
}

export function startTimer(input: Pick<Timer, 'userId' | 'id' | 'minutes' | 'taskId'>, now: number): Timer {
  const length = input.minutes * MINUTE_MS;
  return { ...input, startedAt: now, endsAt: now + length, leftMs: length };
}

export const leftOf = (timer: Timer, now: number) =>
  timer.endsAt === null ? timer.leftMs : Math.max(0, timer.endsAt - now);

export const isOver = (timer: Timer, now: number) => timer.endsAt !== null && now >= timer.endsAt;

export const pauseTimer = (timer: Timer, now: number): Timer => ({
  ...timer,
  endsAt: null,
  leftMs: leftOf(timer, now),
});

export const resumeTimer = (timer: Timer, now: number): Timer => ({ ...timer, endsAt: now + timer.leftMs });

export const sessionOf = (timer: Timer): PendingSession => ({
  id: timer.id,
  user_id: timer.userId,
  task_id: timer.taskId,
  minutes: timer.minutes,
  started_at: new Date(timer.startedAt).toISOString(),
});

/** 25:00, counting down; a part of a second still shows as one. */
export function clockText(ms: number): string {
  const seconds = Math.ceil(ms / 1000);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(Math.floor(seconds / 60))}:${two(seconds % 60)}`;
}

/** Minutes focused on each of these India dates. */
export function minutesByDay(sessions: { minutes: number; started_at: string }[], days: string[]): number[] {
  const totals = new Map(days.map((day) => [day, 0]));
  for (const session of sessions) {
    const day = todayIST(new Date(session.started_at));
    const before = totals.get(day);
    if (before !== undefined) totals.set(day, before + session.minutes);
  }
  return days.map((day) => totals.get(day) ?? 0);
}

export function minutesText(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} h${rest ? ` ${rest} min` : ''}`;
}
