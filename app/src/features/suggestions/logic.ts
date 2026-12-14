/**
 * Plain IST date maths for suggestions: the clash check, the "Noticed ..." words and the task a
 * card becomes. No AI here: the app decides what clashes.
 */
import type { ProposedAction } from '@/features/assistant/actions';
import { istClock, todayIST } from '@/lib/dates';

const DAY_MS = 24 * 60 * 60 * 1000;
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export type CalendarEvent = {
  id: string;
  title: string;
  /** `YYYY-MM-DD` for an all-day event (its `end` is the day after, as Google gives it), else an instant. */
  start: string;
  end: string;
  link?: string;
};

export type DateRange = { starts_on: string | null; ends_on?: string | null };

/** The day `days` after `day` (negative goes back). */
export function addDays(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00.000Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** The IST days an event covers, first and last, both included. */
export function eventDays(event: CalendarEvent): { first: string; last: string } | null {
  if (DATE_ONLY.test(event.start)) {
    const last = DATE_ONLY.test(event.end) ? addDays(event.end, -1) : event.start;
    return { first: event.start, last: last < event.start ? event.start : last };
  }
  const start = Date.parse(event.start);
  const end = Date.parse(event.end);
  if (Number.isNaN(start)) return null;
  const first = todayIST(new Date(start));
  // The end is not part of the event: one ending at midnight does not touch the next day.
  const last = Number.isNaN(end) || end <= start ? first : todayIST(new Date(end - 1));
  return { first, last };
}

/** The events that share at least one IST day with the suggestion's date or range. */
export function clashes(range: DateRange, events: CalendarEvent[]): CalendarEvent[] {
  if (!range.starts_on) return [];
  const from = range.starts_on;
  const to = range.ends_on && range.ends_on >= from ? range.ends_on : from;
  return events.filter((event) => {
    const days = eventDays(event);
    return days !== null && days.first <= to && days.last >= from;
  });
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "12 Dec" for an IST day. */
export function shortDay(day: string): string {
  return `${Number(day.slice(8, 10))} ${MONTHS[Number(day.slice(5, 7)) - 1]}`;
}

/** "Noticed aaj 10:30", "Noticed kal 18:05" or "Noticed 9 Dec". */
export function noticedText(instant: string, now: Date = new Date()): string {
  const time = Date.parse(instant);
  if (Number.isNaN(time)) return 'Noticed';
  const day = todayIST(new Date(time));
  const today = todayIST(now);
  if (day === today) return `Noticed aaj ${istClock(instant)}`;
  if (day === addDays(today, -1)) return `Noticed kal ${istClock(instant)}`;
  return `Noticed ${shortDay(day)}`;
}

/** When an event happens, in words: "Aaj 15:00", "16 Dec 10:30", "16 Dec (poora din)". */
export function eventWhen(event: CalendarEvent, today: string): string {
  const days = eventDays(event);
  if (!days) return '';
  const label = days.first === today ? 'Aaj' : days.first === addDays(today, 1) ? 'Kal' : shortDay(days.first);
  return DATE_ONLY.test(event.start) ? `${label} (poora din)` : `${label} ${istClock(event.start)}`;
}

/**
 * The task a card becomes in the usual preview: its title, and its deadline as the due date at
 * 09:00 IST, so the task's reminder rings that morning. Nothing is saved until Confirm.
 */
export function taskFrom(card: { title: string } & DateRange, today: string): ProposedAction {
  const due = card.starts_on && card.starts_on >= today ? card.starts_on : null;
  return {
    type: 'create_task',
    title: card.title,
    ...(due ? { due_at: new Date(`${due}T09:00:00+05:30`).toISOString() } : {}),
    priority: 2,
  };
}
