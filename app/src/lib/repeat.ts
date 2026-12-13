/**
 * Repeating reminders, for tasks and notes. A schedule starts at its `anchor` (the first date and
 * time chosen) and every later one falls on an India calendar date at the same clock time. India
 * has no daylight saving, so a day is always 24 hours.
 */
import { istDayRange, todayIST } from '@/lib/dates';

export const REPEATS = ['none', 'daily', 'weekly', 'weekdays', 'monthly'] as const;
export type Repeat = (typeof REPEATS)[number];
export const REPEAT_LABELS: Record<Repeat, string> = {
  none: 'Ek baar',
  daily: 'Roz',
  weekly: 'Har hafte',
  weekdays: 'Mon-Fri',
  monthly: 'Har mahine',
};

export const STYLES = ['alarm', 'banner'] as const;
export type RemindStyle = (typeof STYLES)[number];
export const STYLE_LABELS: Record<RemindStyle, string> = { alarm: 'Alarm', banner: 'Banner' };

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
/** When something with a date but no time (IST midnight) is announced. */
export const DATE_ONLY_HOUR = 9;

const midnightOf = (day: string) => Date.parse(istDayRange(day).from);

/** The instant a date and time is announced: a date alone rings at 9 in the morning. */
export function announceAt(instant: number): number {
  const midnight = midnightOf(todayIST(new Date(instant)));
  return instant === midnight ? instant + DATE_ONLY_HOUR * HOUR_MS : instant;
}

const isWeekend = (instant: number) => {
  const weekday = new Date(`${todayIST(new Date(instant))}T00:00:00Z`).getUTCDay();
  return weekday === 0 || weekday === 6;
};

/** `months` after the anchor's month, on the anchor's day or the month's last one. */
function monthly(anchor: number, months: number): number {
  const day = todayIST(new Date(anchor));
  const [year, month, date] = day.split('-').map(Number);
  // Day 0 of the following month is the last day of this one.
  const length = new Date(Date.UTC(year, month + months, 0)).getUTCDate();
  const moved = new Date(Date.UTC(year, month - 1 + months, Math.min(date, length)));
  return midnightOf(moved.toISOString().slice(0, 10)) + (anchor - midnightOf(day));
}

/**
 * The first occurrence later than `after`; null when there is none. The anchor itself is always
 * the first one, whatever day of the week it is.
 */
export function occurrenceAfter(anchor: number, repeat: Repeat, after: number): number | null {
  if (!Number.isFinite(anchor)) return null;
  if (anchor > after) return anchor;
  if (repeat === 'none') return null;

  if (repeat === 'monthly') {
    const [year, month] = todayIST(new Date(anchor)).split('-').map(Number);
    const [endYear, endMonth] = todayIST(new Date(after)).split('-').map(Number);
    let months = Math.max(0, (endYear - year) * 12 + endMonth - month);
    while (monthly(anchor, months) <= after) months += 1;
    return monthly(anchor, months);
  }

  const step = repeat === 'weekly' ? 7 * DAY_MS : DAY_MS;
  let next = anchor + (Math.floor((after - anchor) / step) + 1) * step;
  while (repeat === 'weekdays' && isWeekend(next)) next += DAY_MS;
  return next;
}

/**
 * Where a repeating item moves when it is completed: the next occurrence after both the one being
 * completed and today, so that finishing an overdue one does not leave it overdue again.
 */
export function nextAfterDone(
  due: string,
  anchor: string | null,
  repeat: Repeat,
  today: string,
): string | null {
  if (repeat === 'none') return null;
  const after = Math.max(Date.parse(due), Date.parse(istDayRange(today).to) - 1);
  const next = occurrenceAfter(Date.parse(anchor ?? due), repeat, after);
  return next === null ? null : new Date(next).toISOString();
}

export type Schedule = {
  /** The current occurrence: nothing before it is announced. */
  at: string;
  anchor?: string | null;
  repeat: Repeat;
};

/**
 * The announcement times around `now`: up to `count` still to come, soonest first, and the last one
 * already past (a phone can be late with it).
 */
export function announcements(
  { at, anchor, repeat }: Schedule,
  now: number,
  count: number,
): { coming: number[]; past: number | null } {
  const current = Date.parse(at);
  if (Number.isNaN(current)) return { coming: [], past: null };
  if (repeat === 'none') {
    const time = announceAt(current);
    return time > now ? { coming: [time], past: null } : { coming: [], past: time };
  }

  const start = Date.parse(anchor ?? at);
  const coming: number[] = [];
  let past: number | null = null;
  // A little before now, so that the one just passed is seen too.
  let after = Math.max(current - 1, now - 2 * DAY_MS);
  while (coming.length < count) {
    const next = occurrenceAfter(start, repeat, after);
    if (next === null) break;
    after = next;
    const time = announceAt(next);
    if (time > now) coming.push(time);
    else past = time;
  }
  return { coming, past };
}
