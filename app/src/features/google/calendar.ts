/**
 * Calendar, read-only, straight from the phone: the primary calendar's next 14 days (IST). Used for
 * the briefing (counts and titles of today and tomorrow), "Aage ke events" and the clash check.
 */
import { useQuery } from '@tanstack/react-query';

import { addDays, eventDays, type CalendarEvent } from '@/features/suggestions/logic';
import { istDayRange } from '@/lib/dates';

import { googleGet, useGoogle } from './connection';
import { useGooglePrefs } from './prefs';

const API = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
export const DAYS_AHEAD = 14;
const MAX_EVENTS = 100;
const TITLE_MAX = 120;

type EventsReply = {
  items?: {
    id?: unknown;
    status?: unknown;
    summary?: unknown;
    htmlLink?: unknown;
    start?: { date?: unknown; dateTime?: unknown };
    end?: { date?: unknown; dateTime?: unknown };
  }[];
};

const when = (value: { date?: unknown; dateTime?: unknown } | undefined) =>
  typeof value?.dateTime === 'string' ? value.dateTime : typeof value?.date === 'string' ? value.date : null;

/** The URL for the IST days from `today` to 14 days on. */
export function eventsUrl(today: string): string {
  const params = new URLSearchParams({
    timeMin: istDayRange(today).from,
    timeMax: istDayRange(addDays(today, DAYS_AHEAD)).from,
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: String(MAX_EVENTS),
  });
  return `${API}?${params.toString()}`;
}

export async function listEvents(today: string): Promise<CalendarEvent[]> {
  const reply = (await googleGet(eventsUrl(today))) as EventsReply;
  return (reply.items ?? []).flatMap((item) => {
    const start = when(item.start);
    const end = when(item.end) ?? start;
    if (typeof item.id !== 'string' || item.status === 'cancelled' || !start || !end) return [];
    const title = typeof item.summary === 'string' && item.summary.trim() ? item.summary.trim().slice(0, TITLE_MAX) : '(Bina naam ka event)';
    const link = typeof item.htmlLink === 'string' && item.htmlLink.startsWith('https://') ? item.htmlLink : undefined;
    return [{ id: item.id, title, start, end, ...(link ? { link } : {}) }];
  });
}

export const EVENTS_KEY = 'google-events';

/** The next 14 days, while Google is connected; null when it is not. */
export function useUpcomingEvents(today: string) {
  const google = useGoogle();
  const connected = google.status === 'connected';
  const query = useQuery({
    queryKey: [EVENTS_KEY, today],
    queryFn: () => listEvents(today),
    enabled: connected,
    staleTime: 30 * 60 * 1000,
    retry: false,
  });
  return { ...query, events: connected ? (query.data ?? null) : null, connected };
}

export type DayEvents = { count: number; titles: string[] };
export type CalendarBriefing = { today: DayEvents; tomorrow: DayEvents };

const TITLES_SENT = 5;

function onDay(events: CalendarEvent[], day: string): DayEvents {
  const found = events.filter((event) => {
    const days = eventDays(event);
    return days !== null && days.first <= day && days.last >= day;
  });
  return { count: found.length, titles: found.slice(0, TITLES_SENT).map((event) => event.title.slice(0, 80)) };
}

/** Today's and tomorrow's counts and titles, for the briefing. Nothing else about the events. */
export function calendarBriefing(events: CalendarEvent[], today: string): CalendarBriefing {
  return { today: onDay(events, today), tomorrow: onDay(events, addDays(today, 1)) };
}

/**
 * What the briefing gets from Calendar: undefined while it is still being read (the briefing waits),
 * null when there is nothing to give (not connected, switched off, or it failed).
 */
export function useCalendarForBriefing(today: string): CalendarBriefing | null | undefined {
  const prefs = useGooglePrefs();
  const google = useGoogle();
  const events = useUpcomingEvents(today);
  if (google.status === 'unknown' || !prefs.data) return undefined;
  if (!prefs.data.calendarBriefing || !events.connected) return null;
  if (events.isError) return null;
  if (!events.data) return undefined;
  return calendarBriefing(events.data, today);
}
