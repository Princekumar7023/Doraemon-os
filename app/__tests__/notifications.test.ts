/** Scheduling and permission, against a fake of the Android module. No device, no network. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';

import type { __notifications as Fake } from '../__mocks__/expo-notifications';
import {
  askPermissionOnce,
  ensureNotificationPermission,
  hasNotificationPermission,
} from '@/features/notifications/permissions';
import {
  applyDailyReminders,
  BRIEFING_TEXT,
  cancelAllReminders,
  cancelTaskReminder,
  inBackground,
  LOCKED_NOTE_TEXT,
  MAX_TASK_REMINDERS,
  OCCURRENCES,
  syncNoteReminders,
  notifyBudget,
  scheduleMorningBriefing,
  scheduleTaskReminder,
  scheduleTestReminder,
  scheduleWaterReminders,
  syncTaskReminders,
  TEST_TEXT,
  WATER_TEXT,
} from '@/features/notifications/schedule';
import type { Note } from '@/features/notes/logic';
import type { Task } from '@/features/tasks/logic';

let mockPrefs: Record<string, unknown> | Error = {};
jest.mock('@/features/notifications/prefs', () => ({
  loadReminderPrefs: jest.fn(async () => {
    if (mockPrefs instanceof Error) throw mockPrefs;
    return mockPrefs;
  }),
}));

const fake = (Notifications as unknown as { __notifications: typeof Fake }).__notifications;

// 10:00 IST on Sunday 13 December.
const NOW = new Date('2026-12-13T04:30:00Z');

const task = (over: Partial<Task> = {}): Task => ({
  id: 'task-1',
  title: 'Dentist',
  notes: null,
  due_at: '2026-12-13T11:30:00+00:00', // 17:00 IST
  priority: 2,
  done_at: null,
  ...over,
});

const fireAt = (id: string) => new Date(fake.scheduled.get(id)!.trigger!.date!).toISOString();
const daily = (id: string) => {
  const { hour, minute } = fake.scheduled.get(id)!.trigger!;
  return { hour, minute };
};
/** What a phone set to India's time shows for an IST clock time, whatever zone the tests run in. */
const onPhone = (hhmm: string) => {
  const at = new Date(`2026-12-13T${hhmm}:00+05:30`);
  return { hour: at.getHours(), minute: at.getMinutes() };
};

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW });
  fake.reset();
  fake.grant();
  mockPrefs = { budget_alerts: true };
  await AsyncStorage.clear();
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('task reminders', () => {
  it('fires at the due time, under the task id, with only the title typed', async () => {
    await scheduleTaskReminder(task());

    expect(fake.ids()).toEqual(['task-1']);
    expect(fireAt('task-1')).toBe('2026-12-13T11:30:00.000Z');
    const { content, trigger } = fake.scheduled.get('task-1')!;
    expect(content.title).toBe('Dentist');
    expect(content.body).toBeUndefined();
    expect(trigger).toMatchObject({ type: 'date', channelId: 'reminders-v2' });
    expect(fake.channels.has('reminders-v2')).toBe(true);
  });

  it('fires at 09:00 IST for a date without a time (00:00 IST)', async () => {
    // 18:30 UTC on the 13th is midnight in India, at the start of the 14th.
    await scheduleTaskReminder(task({ due_at: '2026-12-13T18:30:00Z' }));
    expect(fireAt('task-1')).toBe('2026-12-14T03:30:00.000Z');
  });

  it.each([
    ['one minute after midnight IST', '2026-12-13T18:31:00.000Z'],
    ['00:00 UTC, which is 05:30 IST', '2026-12-14T00:00:00.000Z'],
  ])('keeps the time given at %s', async (_case, due) => {
    await scheduleTaskReminder(task({ due_at: due }));
    expect(fireAt('task-1')).toBe(due);
  });

  it.each([
    ['is due in the past', { due_at: '2026-12-13T04:29:00Z' }],
    ['is due this very moment', { due_at: '2026-12-13T04:30:00Z' }],
    ['is today with no time, after 09:00', { due_at: '2026-12-12T18:30:00Z' }],
    ['is done', { done_at: '2026-12-13T04:00:00Z' }],
    ['has no due date', { due_at: null }],
    ['has a date that cannot be read', { due_at: 'soon' }],
  ])('schedules nothing for a task that %s', async (_case, over) => {
    await scheduleTaskReminder(task(over));
    expect(fake.ids()).toEqual([]);
  });

  it('replaces on reschedule, and drops it when the new time is past or the task is done', async () => {
    await scheduleTaskReminder(task());
    await scheduleTaskReminder(task({ due_at: '2026-12-14T11:30:00Z', title: 'Dentist, Dr Rao' }));
    expect(fake.ids()).toEqual(['task-1']);
    expect(fireAt('task-1')).toBe('2026-12-14T11:30:00.000Z');
    expect(fake.scheduled.get('task-1')!.content.title).toBe('Dentist, Dr Rao');

    await scheduleTaskReminder(task({ done_at: NOW.toISOString() }));
    expect(fake.ids()).toEqual([]);
  });

  it('cancels by task id and leaves the others', async () => {
    await scheduleTaskReminder(task());
    await scheduleTaskReminder(task({ id: 'task-2' }));
    await cancelTaskReminder('task-1');
    expect(fake.ids()).toEqual(['task-2']);
  });
});

describe('keeping reminders in step with the task list', () => {
  const list = () => [task(), task({ id: 'task-2', title: 'Rent', due_at: '2026-12-20T05:00:00Z' })];

  it('schedules each open task once, however often it runs', async () => {
    await syncTaskReminders(list(), true);
    await syncTaskReminders(list(), true);
    await Promise.all([syncTaskReminders(list(), true), syncTaskReminders(list(), true)]);

    expect(fake.ids()).toEqual(['task-1', 'task-2']);
    expect(fake.count('schedule')).toBe(2);
    expect(fake.count('cancel')).toBe(0);
  });

  it('cancels a task that was done or deleted', async () => {
    await syncTaskReminders(list(), true);
    await syncTaskReminders([task({ done_at: NOW.toISOString() })], true);
    expect(fake.ids()).toEqual([]);
  });

  it('moves a changed time and a changed title', async () => {
    await syncTaskReminders([task()], true);
    await syncTaskReminders([task({ due_at: '2026-12-13T12:00:00Z' })], true);
    expect(fireAt('task-1')).toBe('2026-12-13T12:00:00.000Z');

    await syncTaskReminders([task({ due_at: '2026-12-13T12:00:00Z', title: 'Doctor' })], true);
    expect(fake.scheduled.get('task-1')!.content.title).toBe('Doctor');
  });

  it('cancels only task reminders when they are switched off', async () => {
    await scheduleWaterReminders(9, 21, 2);
    await syncTaskReminders(list(), true);
    await syncTaskReminders(list(), false);
    expect(fake.ids()).toHaveLength(7);
    expect(fake.ids().every((id) => id.startsWith('water-'))).toBe(true);
  });

  it('keeps a reminder Android is late with, while the task is still open and unchanged', async () => {
    await syncTaskReminders([task()], true);
    // Ten minutes past due, and Android has not delivered it yet.
    jest.setSystemTime(new Date('2026-12-13T11:40:00Z'));
    await syncTaskReminders([task()], true);
    expect(fake.ids()).toEqual(['task-1']);

    await syncTaskReminders([task({ done_at: '2026-12-13T11:40:00Z' })], true);
    expect(fake.ids()).toEqual([]);
  });

  it(`schedules only the ${MAX_TASK_REMINDERS} soonest, well under Android's alarm limit`, async () => {
    const many = Array.from({ length: MAX_TASK_REMINDERS + 5 }, (_, i) =>
      task({ id: `t${i}`, due_at: new Date(NOW.getTime() + (i + 1) * 3_600_000).toISOString() }),
    );
    await syncTaskReminders([...many].reverse(), true);

    expect(fake.scheduled.size).toBe(MAX_TASK_REMINDERS);
    expect(fake.scheduled.has('t0')).toBe(true);
    expect(fake.scheduled.has(`t${MAX_TASK_REMINDERS}`)).toBe(false);
  });

  it('carries on past one reminder that Android refuses', async () => {
    const real = Notifications.scheduleNotificationAsync;
    jest.spyOn(Notifications, 'scheduleNotificationAsync').mockImplementation(async (request) => {
      if (request.identifier === 'task-1') throw new Error('refused');
      return real(request);
    });
    await expect(syncTaskReminders(list(), true)).rejects.toThrow('refused');
    expect(fake.ids()).toEqual(['task-2']);
  });
});

describe('water reminders', () => {
  it('schedules 7 from 09:00 to 21:00 IST, and 7 again when run twice', async () => {
    expect(await scheduleWaterReminders(9, 21, 2)).toBe(7);
    expect(await scheduleWaterReminders(9, 21, 2)).toBe(7);

    expect(fake.ids()).toEqual(
      ['09', '11', '13', '15', '17', '19', '21'].map((hour) => `water-${hour}`),
    );
    expect(daily('water-09')).toEqual(onPhone('09:00'));
    expect(daily('water-21')).toEqual(onPhone('21:00'));
    expect(fake.scheduled.get('water-09')!.content).toMatchObject({ title: WATER_TEXT });
    expect(fake.scheduled.get('water-09')!.trigger).toMatchObject({ type: 'daily', channelId: 'reminders-v2' });
    // Unchanged reminders are left alone, so one Android is late with is not thrown away.
    expect(fake.count('schedule')).toBe(7);
  });

  it('removes the old hours when the range changes', async () => {
    await scheduleWaterReminders(9, 21, 2);
    expect(await scheduleWaterReminders(10, 14, 4)).toBe(2);
    expect(fake.ids()).toEqual(['water-10', 'water-14']);
  });

  it.each([
    [9, 8, 2],
    [-1, 21, 2],
    [9, 24, 2],
    [9, 21, 0],
    [9.5, 21, 2],
  ])('schedules nothing for %d to %d every %d', async (start, end, every) => {
    expect(await scheduleWaterReminders(start, end, every)).toBe(0);
    expect(fake.ids()).toEqual([]);
  });

  it("uses the phone's clock for India's hour when the phone is in another zone", async () => {
    // A phone on UTC: 09:00 IST is 03:30 there.
    jest.spyOn(Date.prototype, 'getHours').mockImplementation(function (this: Date) {
      return this.getUTCHours();
    });
    jest.spyOn(Date.prototype, 'getMinutes').mockImplementation(function (this: Date) {
      return this.getUTCMinutes();
    });
    await scheduleWaterReminders(9, 9, 1);
    expect(daily('water-09')).toEqual({ hour: 3, minute: 30 });
  });
});

describe('the morning briefing', () => {
  it('fires daily at the chosen IST time with fixed words', async () => {
    await scheduleMorningBriefing('08:00');
    await scheduleMorningBriefing('08:00');
    expect(fake.ids()).toEqual(['briefing']);
    expect(daily('briefing')).toEqual(onPhone('08:00'));
    expect(fake.scheduled.get('briefing')!.content.title).toBe(BRIEFING_TEXT);
    expect(BRIEFING_TEXT).toBe('Aaj ki briefing dekh lo');
    expect(fake.count('schedule')).toBe(1);

    await scheduleMorningBriefing('06:45');
    expect(daily('briefing')).toEqual(onPhone('06:45'));
  });

  it.each(['', '8:00', '24:00', '08:60', 'morning'])('schedules nothing for "%s"', async (time) => {
    await scheduleMorningBriefing(time);
    expect(fake.ids()).toEqual([]);
  });

  it('still sets the water reminders when the briefing one fails', async () => {
    const real = Notifications.scheduleNotificationAsync;
    jest.spyOn(Notifications, 'scheduleNotificationAsync').mockImplementation(async (request) => {
      if (request.identifier === 'briefing') throw new Error('refused');
      return real(request);
    });
    const on = { briefing_reminder: true, briefing_time: '08:00', water_reminders: true };
    await expect(applyDailyReminders(on)).rejects.toThrow('refused');
    await scheduleTaskReminder(task()); // queued after the water job, so that has finished
    expect(fake.ids().filter((id) => id.startsWith('water-'))).toHaveLength(7);
  });

  it('follows the switches, one kind at a time', async () => {
    const on = { briefing_reminder: true, briefing_time: '08:00', water_reminders: true };
    await applyDailyReminders(on);
    expect(fake.ids()).toHaveLength(8);
    await applyDailyReminders({ ...on, water_reminders: false });
    expect(fake.ids()).toEqual(['briefing']);
    await applyDailyReminders({ ...on, briefing_reminder: false });
    expect(fake.ids()).toHaveLength(7);
    expect(fake.ids()).not.toContain('briefing');
  });
});

describe('budget alerts', () => {
  it.each([
    ['warn', 'Food budget: 80% kharch ho gaya'],
    ['over', 'Food budget: limit poori ho gayi'],
  ] as const)('shows a %s alert at once, with no amounts', async (status, title) => {
    await notifyBudget('Food', status);
    expect(fake.shown).toHaveLength(1);
    expect(fake.shown[0]).toMatchObject({ identifier: 'budget-Food', content: { title } });
    expect(fake.shown[0].trigger).toEqual({ channelId: 'reminders-v2' });
  });

  it('stays quiet when switched off, or when the setting cannot be read', async () => {
    mockPrefs = { budget_alerts: false };
    await notifyBudget('Food', 'over');
    mockPrefs = new Error('offline');
    await notifyBudget('Food', 'over');
    expect(fake.shown).toEqual([]);
  });

  it('never throws', async () => {
    fake.failing.add('schedule');
    await expect(notifyBudget('Food', 'over')).resolves.toBe(false);
  });
});

describe('permission', () => {
  it('schedules nothing without it, and nothing throws', async () => {
    fake.reset();
    await scheduleTaskReminder(task());
    await syncTaskReminders([task()], true);
    expect(await scheduleWaterReminders(9, 21, 2)).toBe(0);
    await scheduleMorningBriefing('08:00');
    await notifyBudget('Food', 'over');

    expect(fake.ids()).toEqual([]);
    expect(fake.shown).toEqual([]);
    expect(fake.count('requestPermissions')).toBe(0);
  });

  it('creates the channel before asking, as Android 13 needs', async () => {
    fake.reset();
    fake.askable(true);
    expect(await ensureNotificationPermission()).toBe(true);
    expect(fake.calls.indexOf('setChannel')).toBeLessThan(fake.calls.indexOf('requestPermissions'));
    expect(await hasNotificationPermission()).toBe(true);
  });

  it('does not ask again when already granted, or when Android will not show the question', async () => {
    expect(await ensureNotificationPermission()).toBe(true);
    fake.reset();
    expect(await ensureNotificationPermission()).toBe(false);
    expect(fake.count('requestPermissions')).toBe(0);
  });

  it('answers false rather than throwing when Android fails', async () => {
    fake.reset();
    fake.failing.add('getPermissions');
    await expect(ensureNotificationPermission()).resolves.toBe(false);
    await expect(hasNotificationPermission()).resolves.toBe(false);
  });

  it('asks on its own only once ever', async () => {
    fake.reset();
    fake.askable(false);
    await askPermissionOnce();
    await askPermissionOnce();
    expect(fake.count('requestPermissions')).toBe(1);
  });
});

describe('arriving on time', () => {
  it('asks Android for an alarm-clock alarm, which battery saving does not put off', async () => {
    await scheduleTaskReminder(task());
    await scheduleMorningBriefing('08:00');
    await scheduleWaterReminders(9, 9, 1);
    await scheduleTestReminder();

    expect(fake.ids()).toHaveLength(4);
    for (const { trigger } of fake.scheduled.values()) expect(trigger!.delivery).toBe('alarmClock');
  });

  it('rings and vibrates, on a new channel as Android never changes an old one', async () => {
    fake.channels.set('reminders', { name: 'Reminders' });
    await scheduleTaskReminder(task());

    expect([...fake.channels.keys()]).toEqual(['reminders-v2']);
    const channel = fake.channels.get('reminders-v2')!;
    expect(channel).toMatchObject({ importance: 6, enableVibrate: true });
    // No sound of its own: Android then uses the phone's default.
    expect(channel).not.toHaveProperty('sound');
  });
});

describe('the test reminder', () => {
  it('fires a minute from now, the same way a task reminder does', async () => {
    expect(await scheduleTestReminder()).toBe(true);
    expect(fake.ids()).toEqual(['test-reminder']);
    expect(fireAt('test-reminder')).toBe('2026-12-13T04:31:00.000Z');
    const { content, trigger } = fake.scheduled.get('test-reminder')!;
    expect(content.title).toBe(TEST_TEXT);
    expect(trigger).toMatchObject({ type: 'date', channelId: 'reminders-v2' });
  });

  it('is one however often it is asked for, and the other passes leave it alone', async () => {
    await scheduleTestReminder();
    jest.setSystemTime(new Date('2026-12-13T04:30:30Z'));
    await scheduleTestReminder();
    await syncTaskReminders([], true);
    await applyDailyReminders({ briefing_reminder: false, briefing_time: '08:00', water_reminders: false });

    expect(fake.ids()).toEqual(['test-reminder']);
    expect(fireAt('test-reminder')).toBe('2026-12-13T04:31:30.000Z');
  });

  it('says so when permission is missing', async () => {
    fake.reset();
    expect(await scheduleTestReminder()).toBe(false);
    expect(fake.ids()).toEqual([]);
  });

  it('passes on a refusal from Android', async () => {
    fake.failing.add('schedule');
    await expect(scheduleTestReminder()).rejects.toThrow('schedule failed');
  });
});

it('notes a failed background job in an installed app too', async () => {
  const log = jest.spyOn(console, 'warn').mockImplementation(() => {});
  const dev = globalThis as unknown as { __DEV__: boolean };
  dev.__DEV__ = false;
  try {
    inBackground(async () => {
      throw new Error('refused');
    });
    await jest.advanceTimersByTimeAsync(0);
    expect(log).toHaveBeenCalledWith(expect.stringContaining('refused'));
  } finally {
    dev.__DEV__ = true;
  }
});

it('removes everything on cancel all', async () => {
  await scheduleTaskReminder(task());
  await scheduleWaterReminders(9, 21, 2);
  await cancelAllReminders();
  expect(fake.ids()).toEqual([]);
  expect(fake.count('dismissAll')).toBe(1);
});

const note = (over: Partial<Note> = {}): Note => ({
  id: 'note-1',
  title: 'Passbook',
  body: 'secret words',
  folder: 'Inbox',
  updated_at: NOW.toISOString(),
  remind_at: '2026-12-13T11:30:00Z', // 17:00 IST
  ...over,
});

describe('repeating reminders', () => {
  const daily5pm = () => task({ repeat_rule: 'daily', repeat_anchor: '2026-12-13T11:30:00Z' });

  it('sets the next ones ahead, once each, so they ring with the app closed', async () => {
    await syncTaskReminders([daily5pm()], true);
    await syncTaskReminders([daily5pm()], true);

    expect(fake.ids()).toHaveLength(OCCURRENCES);
    expect(fireAt('task-1@2026-12-13')).toBe('2026-12-13T11:30:00.000Z');
    expect(fireAt('task-1@2026-12-19')).toBe('2026-12-19T11:30:00.000Z');
    expect(fake.count('schedule')).toBe(OCCURRENCES);
  });

  it('moves on as time passes, leaving a late one to arrive', async () => {
    await syncTaskReminders([daily5pm()], true);
    jest.setSystemTime(new Date('2026-12-13T11:31:00Z'));
    await syncTaskReminders([daily5pm()], true);

    expect(fake.ids()).toContain('task-1@2026-12-13');
    expect(fake.ids()).toContain('task-1@2026-12-20');
  });

  it('cancels every one of them with the task', async () => {
    await syncTaskReminders([daily5pm()], true);
    await cancelTaskReminder('task-1');
    expect(fake.ids()).toEqual([]);
  });
});

describe('banner or alarm', () => {
  it('differs only by channel: a banner keeps the punctual delivery', async () => {
    await syncTaskReminders([task()], true);
    expect(fake.scheduled.get('task-1')!.trigger).toMatchObject({ channelId: 'reminders-v2', delivery: 'alarmClock' });
    expect(fake.channels.has('reminders-quiet')).toBe(false);

    await syncTaskReminders([task({ remind_style: 'banner' })], true);
    expect(fake.scheduled.get('task-1')!.trigger).toMatchObject({ channelId: 'reminders-quiet', delivery: 'alarmClock' });
    expect(fake.channels.get('reminders-quiet')).toMatchObject({ sound: null, enableVibrate: false });
  });
});

describe('note reminders', () => {
  it('announces the title, apart from the tasks', async () => {
    await syncTaskReminders([task()], true);
    await syncNoteReminders([note()], true);
    await syncTaskReminders([task()], true);

    expect(fake.ids()).toEqual(['note-1', 'task-1']);
    expect(fake.scheduled.get('note-1')!.content.title).toBe('Passbook');
  });

  it('never shows a locked note in a notification', async () => {
    await syncNoteReminders([note({ locked: true, title: '' })], true);
    expect(fake.scheduled.get('note-1')!.content.title).toBe(LOCKED_NOTE_TEXT);
    expect(JSON.stringify([...fake.scheduled.values()])).not.toContain('secret');
  });

  it('is removed with the reminder', async () => {
    await syncNoteReminders([note()], true);
    await syncNoteReminders([note({ remind_at: null })], true);
    expect(fake.ids()).toEqual([]);
  });
});
