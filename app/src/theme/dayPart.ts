import type { dayTint } from './theme';

export type DayPart = keyof typeof dayTint;

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** Which part of the day it is in India: subah 5-11, dopahar 11-16, shaam 16-19, raat 19-5. */
export function dayPartIST(now: Date = new Date()): DayPart {
  const hour = new Date(now.getTime() + IST_OFFSET_MS).getUTCHours();
  if (hour >= 5 && hour < 11) return 'subah';
  if (hour >= 11 && hour < 16) return 'dopahar';
  if (hour >= 16 && hour < 19) return 'shaam';
  return 'raat';
}
