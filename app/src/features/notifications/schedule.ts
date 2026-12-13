/**
 * Local notifications only: nothing is sent from a server.
 *
 * Every reminder has a fixed identifier (a task's id, `water-09`, `briefing`), so scheduling again
 * replaces and can never duplicate. Each one carries `{ kind, at }`, which is how an unchanged one
 * is recognised and left alone. All work runs one job at a time, so that two passes cannot
 * interleave. Times are India's; the words are the task title as typed, or fixed text.
 *
 * The list of pending reminders is the library's own saved copy, not Android's alarms: a phone that
 * force-stops the app drops the alarms and keeps the list. So the first pass of each run sets the
 * unchanged ones again, and only later passes leave them alone.
 */
import * as Notifications from 'expo-notifications';

import type { Task } from '@/features/tasks/logic';
import { istDayRange, todayIST } from '@/lib/dates';

import { CHANNEL_ID, ensureChannel, hasNotificationPermission } from './permissions';
import { loadReminderPrefs, type ReminderPrefs } from './prefs';

// Says no more than is true: the briefing is written when the app is opened.
export const BRIEFING_TEXT = 'Aaj ki briefing dekh lo';
export const WATER_TEXT = 'Paani peene ka time';
export const WATER_HOURS = { start: 9, end: 21, every: 2 } as const;
/** Some phones allow an app 500 alarms; the soonest tasks are the ones that matter. */
export const MAX_TASK_REMINDERS = 60;
export const TEST_TEXT = 'Test reminder: ek minute poora hua';
const TEST_DELAY_MS = 60_000;
const TEST_ID = 'test-reminder';
/** When a task that has a date but no time is announced. */
const DATE_ONLY_HOUR = 9;
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const BRIEFING_ID = 'briefing';

type Kind = 'task' | 'water' | 'briefing' | 'test';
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

const isSame = (request: Pending | undefined, title: string, at: string) =>
  request?.content.title === title && request.content.data?.at === at;

const cancel = (id: string) => Notifications.cancelScheduledNotificationAsync(id);

type Time =
  | { type: Notifications.SchedulableTriggerInputTypes.DATE; date: Date }
  | { type: Notifications.SchedulableTriggerInputTypes.DAILY; hour: number; minute: number };

async function put(identifier: string, title: string, kind: Kind, at: string, time: Time) {
  await Notifications.scheduleNotificationAsync({
    identifier,
    content: { title, data: { kind, at } },
    // An alarm-clock alarm is the one kind that battery saving does not put off. Without the
    // exact-alarm permission (app.json) the library quietly falls back to a late one.
    trigger: { ...time, channelId: CHANNEL_ID, delivery: 'alarmClock' },
  });
  armed.add(identifier);
}

/** The instant a task is announced, past or not; null if it never is. */
export function reminderTime(task: Pick<Task, 'due_at' | 'done_at'>): number | null {
  if (task.done_at || !task.due_at) return null;
  const due = Date.parse(task.due_at);
  if (Number.isNaN(due)) return null;
  const midnight = Date.parse(istDayRange(todayIST(new Date(due))).from);
  return due === midnight ? due + DATE_ONLY_HOUR * HOUR_MS : due;
}

const putTask = (task: Task, at: number) =>
  put(task.id, task.title, 'task', new Date(at).toISOString(), {
    type: Notifications.SchedulableTriggerInputTypes.DATE,
    date: new Date(at),
  });

export function scheduleTaskReminder(task: Task): Promise<void> {
  return inOrder(async () => {
    const at = reminderTime(task);
    if (at === null || at <= Date.now()) return cancel(task.id);
    if (!(await hasNotificationPermission())) return;
    await ensureChannel();
    await putTask(task, at);
  });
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
    await cancel(taskId);
    // And the one already in the notification shade, if it has fired.
    await Notifications.dismissNotificationAsync(taskId);
  });
}

/**
 * Makes the phone's task reminders match the task list: `tasks` is every task that is not deleted.
 * A task that is done, deleted, moved or renamed loses or replaces its reminder.
 */
export function syncTaskReminders(tasks: Task[], enabled: boolean): Promise<void> {
  return inOrder(async () => {
    const pending = await pendingOf('task');
    const now = Date.now();
    const timed = (enabled ? tasks : []).flatMap((task) => {
      const at = reminderTime(task);
      return at === null ? [] : [{ task, at }];
    });
    const wanted = new Map(
      timed
        .filter(({ at }) => at > now)
        .sort((a, b) => a.at - b.at)
        .slice(0, MAX_TASK_REMINDERS)
        .map((entry) => [entry.task.id, entry]),
    );
    // Still pending although its time has passed: Android is late with it. Left to arrive.
    const late = new Set(
      timed.filter(({ at }) => at <= now).map(({ task, at }) => `${task.id} ${new Date(at).toISOString()}`),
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
    for (const { task, at } of wanted.values()) {
      const iso = new Date(at).toISOString();
      if (armed.has(task.id) && isSame(byId.get(task.id), task.title, iso)) continue;
      // One that Android refuses must not cost the others.
      await putTask(task, at).catch((error) => {
        failure ??= error;
      });
    }
    if (failure) throw failure;
  });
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
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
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
