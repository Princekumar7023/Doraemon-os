/**
 * In-memory stand-in for the parts of `expo-notifications` the app uses, behaving as the Android
 * module does: the same identifier replaces, a date already past is dropped, a channel-only trigger
 * shows at once. Jest applies it to every test. Permission starts as refused for good, so tests
 * that are not about notifications never see one.
 */
type Content = { title?: string | null; body?: string | null; data?: Record<string, unknown> };
type Trigger = { type?: string; date?: Date | number; hour?: number; minute?: number; channelId?: string; delivery?: string } | null;
export type FakeRequest = { identifier: string; content: Content; trigger: Trigger };

export const __notifications = {
  scheduled: new Map<string, FakeRequest>(),
  /** Shown at once. */
  shown: [] as FakeRequest[],
  channels: new Map<string, Record<string, unknown>>(),
  permission: { granted: false, canAskAgain: false },
  /** What the user answers when asked. */
  answer: false,
  /** Every native call, in order. */
  calls: [] as string[],
  /** Names of calls that fail. */
  failing: new Set<string>(),
  handler: null as unknown,
  /** Who is listening for taps. */
  taps: new Set<(response: unknown) => void>(),
  /** A tap on a reminder of this kind. */
  tap(kind: string) {
    const response = { notification: { request: { content: { data: { kind } } } } };
    __notifications.taps.forEach((listener) => listener(response));
  },

  grant() {
    __notifications.permission = { granted: true, canAskAgain: true };
  },
  /** Never asked, or refused once: Android still shows the question. */
  askable(answer: boolean) {
    __notifications.permission = { granted: false, canAskAgain: true };
    __notifications.answer = answer;
  },
  ids: () => [...__notifications.scheduled.keys()].sort(),
  count: (name: string) => __notifications.calls.filter((call) => call === name).length,
  reset() {
    __notifications.scheduled.clear();
    __notifications.shown = [];
    __notifications.channels.clear();
    __notifications.permission = { granted: false, canAskAgain: false };
    __notifications.answer = false;
    __notifications.calls = [];
    __notifications.failing.clear();
    __notifications.handler = null;
    __notifications.taps.clear();
  },
};

async function native(name: string) {
  __notifications.calls.push(name);
  // A turn of the event loop, as a real native call takes, so that overlapping work shows up.
  await Promise.resolve();
  if (__notifications.failing.has(name)) throw new Error(`${name} failed`);
}

export const AndroidImportance = { DEFAULT: 5, HIGH: 6 };
export const SchedulableTriggerInputTypes = { DATE: 'date', DAILY: 'daily' };

export function setNotificationHandler(handler: unknown) {
  __notifications.handler = handler;
}

export function addNotificationResponseReceivedListener(listener: (response: unknown) => void) {
  __notifications.taps.add(listener);
  return { remove: () => void __notifications.taps.delete(listener) };
}

export async function setNotificationChannelAsync(id: string, channel: Record<string, unknown>) {
  await native('setChannel');
  __notifications.channels.set(id, channel);
}

export async function deleteNotificationChannelAsync(id: string) {
  await native('deleteChannel');
  __notifications.channels.delete(id);
}

export async function getPermissionsAsync() {
  await native('getPermissions');
  return { ...__notifications.permission };
}

export async function requestPermissionsAsync() {
  await native('requestPermissions');
  const granted = __notifications.permission.canAskAgain && __notifications.answer;
  __notifications.permission = { granted, canAskAgain: __notifications.permission.canAskAgain };
  return { ...__notifications.permission };
}

export async function scheduleNotificationAsync(request: FakeRequest) {
  await native('schedule');
  const { identifier, content, trigger } = request;
  if (!trigger?.type) {
    __notifications.shown.push(request);
    return identifier;
  }
  __notifications.scheduled.delete(identifier);
  const past = trigger.type === 'date' && new Date(trigger.date!).getTime() <= Date.now();
  if (!past) __notifications.scheduled.set(identifier, { identifier, content, trigger });
  return identifier;
}

export async function getAllScheduledNotificationsAsync() {
  await native('getAllScheduled');
  return [...__notifications.scheduled.values()];
}

export async function cancelScheduledNotificationAsync(identifier: string) {
  await native('cancel');
  __notifications.scheduled.delete(identifier);
}

export async function cancelAllScheduledNotificationsAsync() {
  await native('cancelAll');
  __notifications.scheduled.clear();
}

export async function dismissNotificationAsync() {
  await native('dismiss');
}

export async function dismissAllNotificationsAsync() {
  await native('dismissAll');
  __notifications.shown = [];
}
