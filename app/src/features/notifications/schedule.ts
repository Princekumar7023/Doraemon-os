/**
 * Local notifications only: nothing is sent from a server.
 *
 * Every reminder has a fixed identifier (a task's or note's id, `<id>@<date>` for each coming
 * occurrence of a repeating one, `water-09`, `briefing`), so scheduling again
 * replaces and can never duplicate. Each one carries `{ kind, at }`, which is how an unchanged one
 * is recognised and left alone. All work runs one job at a time, so that two passes cannot
 * interleave. Times are India's; the words are the task title as typed, or fixed text.
 *
 * The list of pending reminders is the library's own saved copy, not Android's alarms: a phone that
 * force-stops the app drops the alarms and keeps the list. So the first pass of each run sets the
 * unchanged ones again, and only later passes leave them alone.
 */
import * as Notifications from 'expo-notifications';

import { billReminders, reminderText, type Bill } from '@/features/bills/logic';
import type { Habit } from '@/features/habits/logic';
import type { Note } from '@/features/notes/logic';
import type { Task } from '@/features/tasks/logic';
import { istDayRange, todayIST } from '@/lib/dates';
import { announceAt, announcements, type Repeat, type RemindStyle } from '@/lib/repeat';

import {
  CHANNEL_ID,
  ensureChannel,
  ensureQuietChannel,
  hasNotificationPermission,
  QUIET_CHANNEL_ID,
} from './permissions';
import { loadReminderPrefs, type ReminderPrefs } from './prefs';

// Says no more than is true: the briefing is written when the app is opened.
export const BRIEFING_TEXT = 'Aaj ki briefing dekh lo';
export const WATER_TEXT = 'Paani peene ka time';
export const WATER_HOURS = { start: 9, end: 21, every: 2 } as const;
/** Some phones allow an app 500 alarms; the soonest ones are the ones that matter. */
export const MAX_TASK_REMINDERS = 60;
export const MAX_NOTE_REMINDERS = 30;
export const MAX_HABIT_REMINDERS = 30;
export const MAX_BILL_REMINDERS = 30;
/** How many coming dates of one repeating bill are set (`bill-<id>@<due date>`). */
export const BILL_OCCURRENCES = 3;
/** How many coming occurrences of one repeating item are set, so that they ring unopened. */
export const OCCURRENCES = 7;
/** A locked note's words are never shown, so its reminder says only this. */
export const LOCKED_NOTE_TEXT = 'Ek locked note ka reminder';
export const FOCUS_TEXT = 'Focus poora hua. Thoda break lo.';
const FOCUS_ID = 'focus-end';
export const TEST_TEXT = 'Test reminder: ek minute poora hua';
const TEST_DELAY_MS = 60_000;
const TEST_ID = 'test-reminder';
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const BRIEFING_ID = 'briefing';

type Kind = 'task' | 'note' | 'bill' | 'habit' | 'water' | 'briefing' | 'focus' | 'test';
type Pending = Notifications.NotificationRequest;

let tail: Promise<unknown> = Promise.resolve();
function inOrder<T>(job: () => Promise<T>): Promise<T> {
  const run = tail.then(job);
  tail = run.catch(() => {});
  return run;
}

const two = (n: number) => String(n).padStart(2, '0');

/** Logged in installed apps too (adb logcat): a missed reminder leaves no other trace. */
function warn(error: unknown) {
  console.warn(`[doraemon] reminder failed: ${String((error as Error)?.message ?? error)}`);
}

/** Set in Android's alarms since this run of the app started. */
const armed = new Set<string>();

const pendingOf = async (kind: Kind) =>
  (await Notifications.getAllScheduledNotificationsAsync()).filter(
    (request) => request.content.data?.kind === kind,
  );

const isSame = (request: Pending | undefined, title: string, at: string, style: RemindStyle = 'alarm') =>
  request?.content.title === title &&
  request.content.data?.at === at &&
  (request.content.data?.style ?? 'alarm') === style;

const cancel = (id: string) => Notifications.cancelScheduledNotificationAsync(id);

type Time =
  | { type: Notifications.SchedulableTriggerInputTypes.DATE; date: Date }
  | { type: Notifications.SchedulableTriggerInputTypes.DAILY; hour: number; minute: number };

async function put(
  identifier: string,
  title: string,
  kind: Kind,
  at: string,
  time: Time,
  style: RemindStyle = 'alarm',
) {
  const quiet = style === 'banner';
  if (quiet) await ensureQuietChannel();
  await Notifications.scheduleNotificationAsync({
    identifier,
    content: { title, data: { kind, at, ...(quiet && { style }) } },
    // An alarm-clock alarm is the one kind that battery saving does not put off. Without the
    // exact-alarm permission (app.json) the library quietly falls back to a late one. A banner
    // keeps it, to stay on time: only its channel differs.
    trigger: { ...time, channelId: quiet ? QUIET_CHANNEL_ID : CHANNEL_ID, delivery: 'alarmClock' },
  });
  armed.add(identifier);
}

/** Something with reminders: a task or a note. */
type Remindable = {
  id: string;
  title: string;
  /** The current occurrence; null when there is nothing to announce. */
  at: string | null;
  repeat: Repeat;
  anchor: string | null;
  style: RemindStyle;
};

const ofTask = (task: Task): Remindable => ({
  id: task.id,
  title: task.title,
  at: task.done_at ? null : task.due_at,
  repeat: task.repeat_rule ?? 'none',
  anchor: task.repeat_anchor ?? null,
  style: task.remind_style ?? 'alarm',
});

const ofNote = (note: Note): Remindable => ({
  id: note.id,
  title: note.locked ? LOCKED_NOTE_TEXT : note.title || note.body.slice(0, 100) || 'Note ka reminder',
  at: note.remind_at ?? null,
  repeat: note.remind_repeat ?? 'none',
  anchor: note.remind_at ?? null,
  style: note.remind_style ?? 'alarm',
});

/** The instant a task is next announced, or was if it has no repeat; null if it never is. */
export function reminderTime(task: Pick<Task, 'due_at' | 'done_at'>): number | null {
  if (task.done_at || !task.due_at) return null;
  const due = Date.parse(task.due_at);
  return Number.isNaN(due) ? null : announceAt(due);
}

type Entry = { identifier: string; title: string; at: number; style: RemindStyle };

/** The reminders an item has to come, and the one just past. */
function entriesOf(item: Remindable, now: number): { coming: Entry[]; past: Entry | null } {
  const { at, anchor, repeat, id, title, style } = item;
  if (at === null) return { coming: [], past: null };
  const times = announcements({ at, anchor, repeat }, now, OCCURRENCES);
  const entry = (time: number): Entry => ({
    identifier: repeat === 'none' ? id : `${id}@${todayIST(new Date(time))}`,
    title,
    at: time,
    style,
  });
  return { coming: times.coming.map(entry), past: times.past === null ? null : entry(times.past) };
}

const putEntry = (kind: Kind, { identifier, title, at, style }: Entry) =>
  put(
    identifier,
    title,
    kind,
    new Date(at).toISOString(),
    { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(at) },
    style,
  );

/** True for this item's own reminder and for each of its occurrences. */
const isOf = (identifier: string, id: string) => identifier === id || identifier.startsWith(`${id}@`);

export function scheduleTaskReminder(task: Task): Promise<void> {
  return inOrder(async () => {
    const [next] = entriesOf(ofTask(task), Date.now()).coming;
    if (!next) return cancel(task.id);
    if (!(await hasNotificationPermission())) return;
    await ensureChannel();
    await putEntry('task', next);
  });
}

/** Announces the end of a running focus timer, replacing any earlier one. */
export function scheduleFocusEnd(date: Date): Promise<void> {
  return inOrder(async () => {
    if (date.getTime() <= Date.now() || !(await hasNotificationPermission())) return;
    await ensureChannel();
    await put(FOCUS_ID, FOCUS_TEXT, 'focus', date.toISOString(), {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date,
    });
  });
}

/** For a timer paused or stopped. One that has already ended is left in the shade. */
export function cancelFocusEnd(): Promise<void> {
  return inOrder(() => cancel(FOCUS_ID));
}

/** One minute from now, set the way a task reminder is. False without permission. */
export function scheduleTestReminder(): Promise<boolean> {
  return inOrder(async () => {
    if (!(await hasNotificationPermission())) return false;
    await ensureChannel();
    const date = new Date(Date.now() + TEST_DELAY_MS);
    await put(TEST_ID, TEST_TEXT, 'test', date.toISOString(), {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date,
    });
    return true;
  });
}

export function cancelTaskReminder(taskId: string): Promise<void> {
  return inOrder(async () => {
    const repeats = (await pendingOf('task')).filter(({ identifier }) => isOf(identifier, taskId));
    for (const id of new Set([taskId, ...repeats.map((request) => request.identifier)])) {
      await cancel(id);
      // And the one already in the notification shade, if it has fired.
      await Notifications.dismissNotificationAsync(id);
    }
  });
}

type Entries = { coming: Entry[]; past: Entry | null };

/** Makes the phone's reminders of one kind match what `entriesAt` says there should be. */
function syncList(kind: Kind, entriesAt: (now: number) => Entries[], cap: number): Promise<void> {
  return inOrder(async () => {
    const pending = await pendingOf(kind);
    const now = Date.now();
    const all = entriesAt(now);
    const wanted = new Map(
      all
        .flatMap((one) => one.coming)
        .sort((a, b) => a.at - b.at)
        .slice(0, cap)
        .map((entry) => [entry.identifier, entry]),
    );
    // Still pending although its time has passed: Android is late with it. Left to arrive.
    const late = new Set(
      all.flatMap(({ past }) => (past ? [`${past.identifier} ${new Date(past.at).toISOString()}`] : [])),
    );

    for (const { identifier, content } of pending) {
      if (!wanted.has(identifier) && !late.has(`${identifier} ${content.data?.at}`)) {
        await cancel(identifier);
      }
    }

    if (wanted.size === 0 || !(await hasNotificationPermission())) return;
    await ensureChannel();
    const byId = new Map(pending.map((request) => [request.identifier, request]));
    let failure: unknown;
    for (const entry of wanted.values()) {
      const iso = new Date(entry.at).toISOString();
      if (armed.has(entry.identifier) && isSame(byId.get(entry.identifier), entry.title, iso, entry.style)) {
        continue;
      }
      // One that Android refuses must not cost the others.
      await putEntry(kind, entry).catch((error) => {
        failure ??= error;
      });
    }
    if (failure) throw failure;
  });
}

/**
 * Makes the phone's task reminders match the task list: `tasks` is every task that is not deleted.
 * A task that is done, deleted, moved or renamed loses or replaces its reminder.
 */
export function syncTaskReminders(tasks: Task[], enabled: boolean): Promise<void> {
  return syncList(
    'task',
    (now) => (enabled ? tasks.map((task) => entriesOf(ofTask(task), now)) : []),
    MAX_TASK_REMINDERS,
  );
}

/** The same for notes that have a reminder; `notes` is every note that is not deleted. */
export function syncNoteReminders(notes: Note[], enabled: boolean): Promise<void> {
  return syncList(
    'note',
    (now) => (enabled ? notes.map((note) => entriesOf(ofNote(note), now)) : []),
    MAX_NOTE_REMINDERS,
  );
}

const billId = (id: string, dueOn: string) => `bill-${id}@${dueOn}`;

function billEntries(bill: Bill, now: number): Entries {
  const { coming, past } = billReminders(bill, now, BILL_OCCURRENCES);
  const entry = ({ dueOn, time }: { dueOn: string; time: number }): Entry => ({
    identifier: billId(bill.id, dueOn),
    title: reminderText(bill),
    at: time,
    style: bill.remind_style,
  });
  return { coming: coming.map(entry), past: past ? entry(past) : null };
}

/** The same for bills; `bills` is every bill still to be paid. */
export function syncBillReminders(bills: Bill[], enabled: boolean): Promise<void> {
  return syncList(
    'bill',
    (now) => (enabled ? bills.map((bill) => billEntries(bill, now)) : []),
    MAX_BILL_REMINDERS,
  );
}

/** Takes a paid date's notification out of the shade. A failure is only noted. */
export function dismissBillReminder(id: string, dueOn: string): void {
  inBackground(() => Notifications.dismissNotificationAsync(billId(id, dueOn)));
}

/** Android's daily trigger follows the phone's own zone, so India's time is converted to it. */
function phoneClock(hour: number, minute: number): { hour: number; minute: number } {
  const midnight = Date.parse(istDayRange(todayIST()).from);
  const at = new Date(midnight + hour * HOUR_MS + minute * 60_000);
  return { hour: at.getHours(), minute: at.getMinutes() };
}

/** Whether India's clock read this time less than an hour ago, today or last night. */
function dueInLastHour({ hour, minute }: { hour: number; minute: number }): boolean {
  const today = Date.parse(istDayRange(todayIST()).from) + hour * HOUR_MS + minute * 60_000;
  const since = (Date.now() - today + DAY_MS) % DAY_MS;
  return since < HOUR_MS;
}

async function putDaily(
  id: string,
  title: string,
  kind: Kind,
  istTime: { hour: number; minute: number },
  pending: Pending[],
) {
  const { hour, minute } = phoneClock(istTime.hour, istTime.minute);
  const at = `${two(hour)}:${two(minute)}`;
  // Left alone when unchanged: replacing it would drop one that Android is late with. After a
  // restart that holds only for one just due.
  const unchanged = isSame(pending.find((request) => request.identifier === id), title, at);
  if (unchanged && (armed.has(id) || dueInLastHour(istTime))) return;
  await put(id, title, kind, at, {
    type: Notifications.SchedulableTriggerInputTypes.DAILY,
    hour,
    minute,
  });
}

export function scheduleMorningBriefing(hhmm: string): Promise<void> {
  return inOrder(async () => {
    const time = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm);
    if (!time) return cancel(BRIEFING_ID);
    if (!(await hasNotificationPermission())) return;
    await ensureChannel();
    const istTime = { hour: Number(time[1]), minute: Number(time[2]) };
    await putDaily(BRIEFING_ID, BRIEFING_TEXT, 'briefing', istTime, await pendingOf('briefing'));
  });
}

/** Daily from `startHour` to `endHour` (India), replacing earlier ones. Returns how many there are. */
export function scheduleWaterReminders(
  startHour: number,
  endHour: number,
  everyHours: number,
): Promise<number> {
  return inOrder(async () => {
    const valid =
      [startHour, endHour, everyHours].every(Number.isInteger) &&
      startHour >= 0 &&
      endHour <= 23 &&
      endHour >= startHour &&
      everyHours >= 1;
    const hours: number[] = [];
    for (let hour = startHour; valid && hour <= endHour; hour += everyHours) hours.push(hour);
    const idOf = (hour: number) => `water-${two(hour)}`;

    const pending = await pendingOf('water');
    const wanted = new Set(hours.map(idOf));
    for (const { identifier } of pending) {
      if (!wanted.has(identifier)) await cancel(identifier);
    }

    if (hours.length === 0 || !(await hasNotificationPermission())) return 0;
    await ensureChannel();
    for (const hour of hours) {
      await putDaily(idOf(hour), WATER_TEXT, 'water', { hour, minute: 0 }, pending);
    }
    return hours.length;
  });
}

const cancelWaterReminders = () =>
  inOrder(async () => {
    for (const { identifier } of await pendingOf('water')) await cancel(identifier);
  });

/** How many coming days are set for a habit that is ticked before today's time. */
export const HABIT_DAYS_AHEAD = 7;
const NO_TICKS: ReadonlySet<string> = new Set();

type HabitTime = { id: string; title: string; hour: number; minute: number };

/** India's `hour:minute`, `days` after today. */
const istInstant = ({ hour, minute }: { hour: number; minute: number }, days: number) =>
  Date.parse(istDayRange(todayIST()).from) + days * DAY_MS + hour * HOUR_MS + minute * 60_000;

/**
 * One reminder for each habit in use that has a time. `habits` is every habit that is not deleted;
 * an archived one, or one whose time was cleared, loses its reminder.
 *
 * It is a daily one, except for a habit in `doneToday` whose time is still to come: a daily trigger
 * would ring today, so the coming days are set one by one (`habit-<id>@<date>`) instead, and the
 * daily one returns at the first pass after today's time.
 */
export function syncHabitReminders(habits: Habit[], doneToday: ReadonlySet<string> = NO_TICKS): Promise<void> {
  return inOrder(async () => {
    const timed: HabitTime[] = habits
      .flatMap((habit) => {
        const time = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(habit.remind_time ?? '');
        if (!time || habit.archived_at) return [];
        return [{ id: habit.id, title: habit.name, hour: Number(time[1]), minute: Number(time[2]) }];
      })
      .slice(0, MAX_HABIT_REMINDERS);

    const now = Date.now();
    const skips = (habit: HabitTime) => doneToday.has(habit.id) && istInstant(habit, 0) > now;
    const daily = new Map(timed.filter((habit) => !skips(habit)).map((habit) => [`habit-${habit.id}`, habit]));
    const dated = new Map(
      timed.filter(skips).flatMap((habit) =>
        Array.from({ length: HABIT_DAYS_AHEAD }, (_, index) => {
          const at = istInstant(habit, index + 1);
          const identifier: string = `habit-${habit.id}@${todayIST(new Date(at))}`;
          return [identifier, { title: habit.title, at }] as const;
        }),
      ),
    );

    const pending = await pendingOf('habit');
    for (const { identifier, content } of pending) {
      if (daily.has(identifier) || dated.has(identifier)) continue;
      // One whose time has just passed, for a habit still open, is Android being late: left to arrive.
      const [id, date] = identifier.slice('habit-'.length).split('@');
      const late = now - Date.parse(String(content.data?.at));
      if (date && late >= 0 && late < HOUR_MS && daily.has(`habit-${id}`) && !doneToday.has(id)) continue;
      await cancel(identifier);
    }

    if (daily.size + dated.size === 0 || !(await hasNotificationPermission())) return;
    await ensureChannel();
    for (const [id, { title, hour, minute }] of daily) {
      await putDaily(id, title, 'habit', { hour, minute }, pending);
    }
    const byId = new Map(pending.map((request) => [request.identifier, request]));
    for (const [identifier, { title, at }] of dated) {
      if (armed.has(identifier) && isSame(byId.get(identifier), title, new Date(at).toISOString())) continue;
      await putEntry('habit', { identifier, title, at, style: 'alarm' });
    }
  });
}

/** The two repeating reminders, as the settings say. */
export async function applyDailyReminders(
  prefs: Pick<ReminderPrefs, 'briefing_reminder' | 'briefing_time' | 'water_reminders'>,
): Promise<void> {
  // Both are queued at once: a later call cannot get between them, and one failing does not
  // skip the other.
  await Promise.all([
    prefs.briefing_reminder
      ? scheduleMorningBriefing(prefs.briefing_time)
      : inOrder(() => cancel(BRIEFING_ID)),
    prefs.water_reminders
      ? scheduleWaterReminders(WATER_HOURS.start, WATER_HOURS.end, WATER_HOURS.every)
      : cancelWaterReminders(),
  ]);
}

/**
 * Shown at once. Never throws: an alert must not turn a saved expense into an error. True when it
 * was shown, so the caller knows whether to remember it as given.
 */
export async function notifyBudget(category: string, status: 'warn' | 'over'): Promise<boolean> {
  try {
    const { budget_alerts } = await loadReminderPrefs();
    if (!budget_alerts || !(await hasNotificationPermission())) return false;
    await ensureChannel();
    const name = category === 'Overall' ? 'Mahine ka' : category;
    const title =
      status === 'over' ? `${name} budget: limit poori ho gayi` : `${name} budget: 80% kharch ho gaya`;
    await Notifications.scheduleNotificationAsync({
      identifier: `budget-${category}`,
      content: { title },
      trigger: { channelId: CHANNEL_ID },
    });
    return true;
  } catch (error) {
    warn(error);
    return false;
  }
}

/** On sign-out: nothing typed by this account may show up afterwards. */
export function cancelAllReminders(): Promise<void> {
  return inOrder(async () => {
    await Notifications.cancelAllScheduledNotificationsAsync();
    await Notifications.dismissAllNotificationsAsync();
  });
}

/** Without a handler Android shows nothing while the app is open. */
export function showWhileOpen(): void {
  try {
    Notifications.setNotificationHandler({
      handleNotification: async (notification) => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: notification?.request?.content?.data?.style !== 'banner',
        shouldSetBadge: false,
      }),
    });
  } catch (error) {
    warn(error);
  }
}

/** Calls `open` when the briefing reminder is tapped. Returns what stops listening. */
export function onBriefingTap(open: () => void): () => void {
  try {
    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      if (response.notification.request.content.data?.kind === 'briefing') open();
    });
    return () => subscription.remove();
  } catch (error) {
    warn(error);
    return () => {};
  }
}

/** Runs a reminder job in the background: a failure is noted, never shown as a crash. */
export function inBackground(job: () => Promise<unknown>): void {
  void job().catch(warn);
}
