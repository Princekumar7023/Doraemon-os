/**
 * What happens after the app's process was stopped. Some phones force-stop an app that is swiped
 * away: Android then drops its alarms, but the library's saved list still shows every reminder as
 * pending. Each test loads the scheduler twice, as two runs of the app. No device, no network.
 */
import type { __notifications as Fake } from '../__mocks__/expo-notifications';
import type { Task } from '@/features/tasks/logic';

jest.mock('@/features/notifications/prefs', () => ({ loadReminderPrefs: jest.fn() }));

type Scheduler = typeof import('@/features/notifications/schedule');

// 09:10 IST on Sunday 13 December: ten minutes after the first water reminder.
const NOW = new Date('2026-12-13T03:40:00Z');
const WATER_LATER = ['11', '13', '15', '17', '19', '21'].map((hour) => `water-${hour}`);

const task: Task = {
  id: 'task-1',
  title: 'Dentist',
  notes: null,
  due_at: '2026-12-13T11:30:00+00:00',
  priority: 2,
  done_at: null,
};

/** One run of the app, with its own memory. `saved` is what the phone had kept from before. */
function run(saved?: (typeof Fake)['scheduled']) {
  let app!: Scheduler;
  let fake!: typeof Fake;
  jest.isolateModules(() => {
    fake = require('expo-notifications').__notifications;
    app = require('@/features/notifications/schedule');
  });
  fake.reset();
  fake.grant();
  saved?.forEach((request, id) => fake.scheduled.set(id, request));
  return { app, fake };
}

const daily = { briefing_reminder: true, briefing_time: '08:00', water_reminders: true };

beforeEach(() => jest.useFakeTimers({ now: NOW }));
afterEach(() => jest.useRealTimers());

it('sets a saved task reminder again, once, after a restart', async () => {
  const first = run();
  await first.app.syncTaskReminders([task], true);

  const second = run(first.fake.scheduled);
  await second.app.syncTaskReminders([task], true);
  await second.app.syncTaskReminders([task], true);

  expect(second.fake.count('schedule')).toBe(1);
  expect(second.fake.count('cancel')).toBe(0);
  expect(second.fake.ids()).toEqual(['task-1']);
});

it('leaves a task reminder whose time has passed as it is', async () => {
  const first = run();
  await first.app.syncTaskReminders([task], true);

  jest.setSystemTime(new Date('2026-12-13T11:40:00Z'));
  const second = run(first.fake.scheduled);
  await second.app.syncTaskReminders([task], true);

  expect(second.fake.count('schedule')).toBe(0);
  expect(second.fake.ids()).toEqual(['task-1']);
});

it('sets the repeating reminders again, but not one that was due in the last hour', async () => {
  const first = run();
  await first.app.applyDailyReminders(daily);

  const second = run(first.fake.scheduled);
  const scheduled = jest.fn();
  const original = second.fake.scheduled.set.bind(second.fake.scheduled);
  jest.spyOn(second.fake.scheduled, 'set').mockImplementation((id, request) => {
    scheduled(id);
    return original(id, request);
  });
  await second.app.applyDailyReminders(daily);
  await second.app.applyDailyReminders(daily);

  // The briefing (08:00) was 70 minutes ago, so it is set again; 09:00 water is left to arrive.
  expect(scheduled.mock.calls.map(([id]) => id).sort()).toEqual(['briefing', ...WATER_LATER]);
  expect(second.fake.count('cancel')).toBe(0);
});

it("counts an hour across midnight: last night's briefing may still be on its way", async () => {
  const first = run();
  await first.app.scheduleMorningBriefing('23:30');

  jest.setSystemTime(new Date('2026-12-13T18:40:00Z')); // 00:10 IST
  const second = run(first.fake.scheduled);
  await second.app.scheduleMorningBriefing('23:30');

  expect(second.fake.count('schedule')).toBe(0);
});
