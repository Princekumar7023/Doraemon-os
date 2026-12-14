/**
 * Reminders following the real task hooks and settings, against in-memory tables and a fake of the
 * Android module. No device, no network.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import type { PropsWithChildren } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import type { __notifications as Fake } from '../__mocks__/expo-notifications';
import { createFakeHabitTables } from '../test-utils/fake-habit-tables';
import { createFakeHealthTables } from '../test-utils/fake-health-tables';
import { createFakeTasksTable } from '../test-utils/fake-tasks-table';
import { NETWORK_ERROR } from '../test-utils/errors';
import { ReminderSync } from '@/features/notifications/ReminderSync';
import { useCreateTask, useDeleteTask, useToggleTask, useUpdateTask } from '@/features/tasks/queries';

const mockTasks = createFakeTasksTable();
const mockSettings = createFakeHealthTables();
const mockHabits = createFakeHabitTables();
let mockStatus: 'loading' | 'signedOut' | 'signedIn' = 'signedIn';
jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: (name: string) => {
      if (name === 'habits' || name === 'habit_logs') return mockHabits.from(name);
      return name === 'tasks' ? mockTasks.from(name) : mockSettings.from(name);
    },
  },
}));
jest.mock('@/lib/auth', () => ({ useAuth: () => ({ status: mockStatus }) }));

const fake = (Notifications as unknown as { __notifications: typeof Fake }).__notifications;

// 10:00 IST on Sunday 13 December.
const NOW = new Date('2026-12-13T04:30:00Z');
const DUE = '2026-12-13T11:30:00.000Z';
const WATER = ['09', '11', '13', '15', '17', '19', '21'].map((hour) => `water-${hour}`);
const DAILY = ['briefing', ...WATER];

let client: QueryClient;
let foreground: ((state: string) => void)[];

const taskIds = () => fake.ids().filter((id) => !DAILY.includes(id));
/** Lets the queries answer and the queued work finish. */
const settle = () => act(() => jest.advanceTimersByTimeAsync(100));
const backToApp = async () => {
  await act(async () => foreground.forEach((listener) => listener('active')));
  await settle();
};

async function start() {
  const view = await renderHook(
    () => ({
      create: useCreateTask(),
      update: useUpdateTask(),
      toggle: useToggleTask(),
      remove: useDeleteTask(),
    }),
    {
      wrapper: ({ children }: PropsWithChildren) => (
        <QueryClientProvider client={client}>
          <ReminderSync />
          {children}
        </QueryClientProvider>
      ),
    },
  );
  await settle();
  return view;
}

const open = () => mockTasks.add({ title: 'Dentist', due_at: DUE });

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW });
  fake.reset();
  fake.grant();
  mockTasks.reset();
  mockSettings.reset();
  mockHabits.reset();
  mockStatus = 'signedIn';
  foreground = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    foreground.push(listener as (state: string) => void);
    return { remove: () => {} } as ReturnType<typeof AppState.addEventListener>;
  });
  await AsyncStorage.clear();
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
});

afterEach(async () => {
  await settle();
  client.clear();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it('schedules what is already saved when the app opens', async () => {
  const saved = open();
  await start();

  expect(fake.ids()).toEqual([...DAILY, saved.id].sort());
  expect(fake.handler).not.toBeNull();
});

it('follows a task through create, move, done, reopen and delete', async () => {
  const { result } = await start();
  expect(taskIds()).toEqual([]);

  await act(() => result.current.create.mutateAsync({ title: 'Dentist', due_at: DUE, priority: 2 }));
  await settle();
  const [id] = taskIds();
  expect(taskIds()).toHaveLength(1);

  await act(() =>
    result.current.update.mutateAsync({ id, title: 'Dentist', due_at: '2026-12-14T05:00:00Z', priority: 2 }),
  );
  await settle();
  expect(taskIds()).toEqual([id]);
  expect(new Date(fake.scheduled.get(id)!.trigger!.date!).toISOString()).toBe('2026-12-14T05:00:00.000Z');

  const row = () => ({ ...mockTasks.rows[0], priority: 2 as const });
  await act(() => result.current.toggle.mutateAsync(row()));
  await settle();
  expect(taskIds()).toEqual([]);

  await act(() => result.current.toggle.mutateAsync(row()));
  await settle();
  expect(taskIds()).toEqual([id]);

  await act(() => result.current.remove.mutateAsync(row()));
  await settle();
  expect(taskIds()).toEqual([]);
});

it('keeps the reminder when marking done fails', async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  const saved = open();
  const { result } = await start();
  mockTasks.error = NETWORK_ERROR;

  await act(() => result.current.toggle.mutateAsync({ ...saved, priority: 2 }).catch(() => {}));
  await settle();

  expect(taskIds()).toEqual([saved.id]);
});

it('picks up a task saved by someone else, such as the Assistant, once the list reloads', async () => {
  await start();
  const added = open();
  await act(() => client.invalidateQueries({ queryKey: ['tasks'] }));
  await settle();

  expect(taskIds()).toEqual([added.id]);
});

it('leaves reminders alone when the tasks cannot be loaded', async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  await Notifications.scheduleNotificationAsync({
    identifier: 'earlier',
    content: { title: 'Earlier', data: { kind: 'task', at: DUE } },
    trigger: { type: 'date', date: new Date(DUE) } as Notifications.DateTriggerInput,
  });
  mockTasks.error = NETWORK_ERROR;
  await start();

  expect(taskIds()).toEqual(['earlier']);
});

it('touches nothing when the reminder settings cannot be loaded', async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  mockSettings.failing.add('user_settings');
  open();
  await start();

  expect(fake.ids()).toEqual([]);
  expect(fake.count('cancel')).toBe(0);
  expect(fake.count('requestPermissions')).toBe(0);
});

it('follows the switches in the saved settings', async () => {
  mockSettings.settings = {
    water_goal_ml: 3000,
    calorie_goal: 2000,
    task_reminders: false,
    water_reminders: false,
    briefing_time: '07:30',
  };
  open();
  await start();

  expect(fake.ids()).toEqual(['briefing']);
});

it('schedules nothing and does not crash when permission is refused', async () => {
  fake.reset();
  open();
  const { result } = await start();
  await act(() => result.current.create.mutateAsync({ title: 'Rent', due_at: DUE, priority: 2 }));
  await backToApp();

  expect(fake.ids()).toEqual([]);
  expect(fake.count('requestPermissions')).toBe(0);
  expect(mockTasks.rows).toHaveLength(2);
});

it('asks once after sign-in, and schedules as soon as the answer is yes', async () => {
  fake.reset();
  fake.askable(true);
  const saved = open();
  await start();
  await settle();

  expect(fake.count('requestPermissions')).toBe(1);
  expect(taskIds()).toEqual([saved.id]);
});

it('does not ask when every reminder is switched off', async () => {
  fake.reset();
  fake.askable(true);
  mockSettings.settings = {
    water_goal_ml: 3000,
    calorie_goal: 2000,
    task_reminders: false,
    briefing_reminder: false,
    water_reminders: false,
    budget_alerts: false,
  };
  await start();

  expect(fake.count('requestPermissions')).toBe(0);
});

it('schedules on coming back after permission was allowed in phone settings', async () => {
  fake.reset();
  const saved = open();
  await start();
  expect(fake.ids()).toEqual([]);

  fake.grant();
  await backToApp();
  expect(taskIds()).toEqual([saved.id]);
});

it('removes every reminder on sign-out', async () => {
  open();
  const view = await start();
  expect(fake.ids()).not.toEqual([]);

  mockStatus = 'signedOut';
  client.clear();
  await view.rerender(undefined);
  await settle();

  expect(fake.ids()).toEqual([]);
});

it('does nothing while the session is still being read', async () => {
  mockStatus = 'loading';
  await start();
  expect(fake.calls).toEqual([]);
});

it('a tap on the briefing reminder opens Home, where the briefing is', async () => {
  const navigate = jest.spyOn(router, 'navigate').mockImplementation(() => {});
  await start();

  await act(async () => fake.tap('water'));
  expect(navigate).not.toHaveBeenCalled();
  await act(async () => fake.tap('briefing'));
  expect(navigate).toHaveBeenCalledWith('/');
  navigate.mockRestore();
});

describe('a habit already ticked today', () => {
  const habitIds = () => fake.ids().filter((id) => id.startsWith('habit-')).sort();
  const days = (...numbers: number[]) => numbers.map((day) => `habit-read@2026-12-${day}`);

  it('is not rung today: the coming days are set one by one', async () => {
    mockHabits.addHabit({ id: 'read', name: 'Padhai', remind_time: '21:00' });
    mockHabits.tick('read', '2026-12-13');
    await start();
    await waitFor(() => expect(habitIds()).toEqual(days(14, 15, 16, 17, 18, 19, 20)));
  });

  it('gets its daily reminder back once unticked', async () => {
    mockHabits.addHabit({ id: 'read', name: 'Padhai', remind_time: '21:00' });
    mockHabits.tick('read', '2026-12-13');
    await start();
    await waitFor(() => expect(habitIds()).toHaveLength(7));

    mockHabits.logs.length = 0;
    await act(() => client.invalidateQueries({ queryKey: ['habit_logs'] }));
    await settle();
    expect(habitIds()).toEqual(['habit-read']);
  });

  it('keeps the daily one when its time has already passed, or it is not ticked', async () => {
    mockHabits.addHabit({ id: 'read', name: 'Padhai', remind_time: '07:00' });
    mockHabits.addHabit({ id: 'run', name: 'Daud', remind_time: '21:00' });
    mockHabits.tick('read', '2026-12-13');
    mockHabits.tick('run', '2026-12-12');
    await start();
    await waitFor(() => expect(habitIds()).toEqual(['habit-read', 'habit-run']));
  });
});
