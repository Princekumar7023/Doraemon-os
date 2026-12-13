/** Settings as Prince uses it: the daily goals and reminders, against an in-memory table. No network. */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import * as Notifications from 'expo-notifications';
import type { PropsWithChildren } from 'react';
import { Linking } from 'react-native';

import type { __notifications as Fake } from '../__mocks__/expo-notifications';
import SettingsRoute from '../app/more/settings';
import { createFakeHealthTables, FAKE_USER_ID } from '../test-utils/fake-health-tables';
import { DENIED_ERROR, NETWORK_ERROR } from '../test-utils/errors';
import { glows } from '../test-utils/glows';

const mockDb = createFakeHealthTables();
jest.mock('@/lib/supabase', () => ({
  supabase: { from: (name: string) => mockDb.from(name) },
}));
jest.mock('@/lib/auth', () => ({
  useAuth: () => ({
    session: { user: { id: 'user-1', email: 'owner@example.com' } },
    signOut: jest.fn(),
  }),
}));

type PickerProps = {
  mode: string;
  value: Date;
  onValueChange: (event: unknown, date: Date) => void;
};
let mockPicker: PickerProps | null = null;
jest.mock('@expo/ui/community/datetime-picker', () => ({
  __esModule: true,
  default: (props: PickerProps) => {
    mockPicker = props;
    return null;
  },
}));

const fake = (Notifications as unknown as { __notifications: typeof Fake }).__notifications;

// The first test compiles the screen, which takes longer than 5 s on a cold Jest cache.
jest.setTimeout(30_000);

let client: QueryClient;

const press = async (testID: string) => {
  await fireEvent.press(screen.getByTestId(testID));
};
const type = async (testID: string, text: string) => {
  await fireEvent.changeText(screen.getByTestId(testID), text);
};
const value = (testID: string) => screen.getByTestId(testID).props.value;

async function renderScreen() {
  await renderRouter(
    { index: SettingsRoute },
    {
      wrapper: ({ children }: PropsWithChildren) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    },
  );
  await waitFor(() => expect(screen.queryByTestId('goals-loading')).toBeNull());
  await waitFor(() => expect(screen.queryByTestId('reminders-loading')).toBeNull());
}

const checked = (testID: string) => screen.getByTestId(testID).props.accessibilityState.checked;

beforeEach(() => {
  fake.reset();
  fake.grant();
  mockPicker = null;
  mockDb.reset();
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
});

afterEach(() => {
  client.clear();
  jest.restoreAllMocks();
});

it('shows the saved goals, with nothing to save yet', async () => {
  mockDb.settings = { water_goal_ml: 2500, calorie_goal: 1800 };
  await renderScreen();

  expect(value('goal-water')).toBe('2500');
  expect(value('goal-calories')).toBe('1800');
  expect(screen.getByTestId('goal-save')).toBeDisabled();
  expect(screen.getByTestId('sign-out')).toBeOnTheScreen();
});

it("updates the user's own row with any goals typed in", async () => {
  await renderScreen();
  await type('goal-water', '3,500');
  await type('goal-calories', '2200');
  await press('goal-save');

  await waitFor(() => expect(screen.getByText('Goal save ho gaya')).toBeOnTheScreen());
  expect(mockDb.settings).toEqual({ water_goal_ml: 3500, calorie_goal: 2200 });
  expect(mockDb.writes()).toEqual([
    { table: 'user_settings', op: 'update', payload: { water_goal_ml: 3500, calorie_goal: 2200 } },
  ]);
  expect(mockDb.filtered).toContainEqual(['user_id', FAKE_USER_ID]);
  expect(value('goal-water')).toBe('3500');
  // Health reads the same cached goals.
  expect(client.getQueryData(['user_settings', 'goals'])).toEqual({
    water_goal_ml: 3500,
    calorie_goal: 2200,
  });
});

it.each(['', '   ', '0', '-5', '12.5', 'abc', '20001'])('refuses the goal "%s"', async (goal) => {
  await renderScreen();
  await type('goal-water', goal);

  expect(screen.getByTestId('goal-save')).toBeDisabled();
  await press('goal-save');
  expect(mockDb.writes()).toEqual([]);
});

it('saves once on a double tap', async () => {
  await renderScreen();
  await type('goal-water', '3500');
  const button = screen.getByTestId('goal-save');
  await act(async () => {
    void fireEvent.press(button);
    void fireEvent.press(button);
  });

  await waitFor(() => expect(screen.getByText('Goal save ho gaya')).toBeOnTheScreen());
  expect(mockDb.writes()).toHaveLength(1);
});

it('keeps what was typed and says why when saving fails', async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  await renderScreen();
  await type('goal-water', '3500');
  mockDb.error = DENIED_ERROR;
  await press('goal-save');

  await waitFor(() => expect(screen.getByTestId('goal-error')).toHaveTextContent(/code 42501/));
  expect(value('goal-water')).toBe('3500');
  expect(screen.queryByText('Goal save ho gaya')).toBeNull();

  mockDb.error = NETWORK_ERROR;
  await press('goal-save');
  await waitFor(() => expect(screen.getByTestId('goal-error')).toHaveTextContent(/[Ii]nternet/));
});

it('offers a retry, and no form to save over, when the goals cannot load', async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  mockDb.settings = { water_goal_ml: 2500, calorie_goal: 1800 };
  mockDb.error = NETWORK_ERROR;
  await renderScreen();

  expect(screen.getByText('Goal load nahi hue.')).toBeOnTheScreen();
  expect(screen.queryByTestId('goal-water')).toBeNull();
  expect(screen.getByTestId('sign-out')).toBeOnTheScreen();

  mockDb.error = null;
  await press('goals-retry');
  await waitFor(() => expect(value('goal-water')).toBe('2500'));
});

it('glows only once there is a goal to save', async () => {
  await renderScreen();
  expect(glows()).toHaveLength(0);
  await type('goal-water', '2500');
  expect(glows()).toHaveLength(1);
});

describe('reminders', () => {
  const SWITCHES = ['task', 'briefing', 'water', 'budget'].map((kind) => `reminder-${kind}`);

  it('shows a switch for each kind and the briefing time, as saved', async () => {
    mockDb.settings = {
      water_goal_ml: 3000,
      calorie_goal: 2000,
      water_reminders: false,
      briefing_time: '07:30',
    };
    await renderScreen();

    expect(SWITCHES.map(checked)).toEqual([true, true, false, true]);
    expect(screen.getByText('7:30 AM')).toBeOnTheScreen();
    expect(screen.queryByTestId('notifications-off')).toBeNull();
  });

  it("saves one switch at a time to the user's own row", async () => {
    await renderScreen();
    await press('reminder-water');

    await waitFor(() => expect(mockDb.settings).toMatchObject({ water_reminders: false }));
    expect(mockDb.writes()).toEqual([
      { table: 'user_settings', op: 'update', payload: { water_reminders: false } },
    ]);
    expect(mockDb.filtered).toContainEqual(['user_id', FAKE_USER_ID]);
    await waitFor(() => expect(checked('reminder-water')).toBe(false));
  });

  it('puts a switch back and says why when saving fails', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    await renderScreen();
    mockDb.error = NETWORK_ERROR;
    await press('reminder-task');

    await waitFor(() => expect(screen.getByTestId('reminder-error')).toHaveTextContent(/[Ii]nternet/));
    expect(checked('reminder-task')).toBe(true);
  });

  it('saves a new briefing time picked from the clock', async () => {
    await renderScreen();
    await press('briefing-time');
    expect(mockPicker?.mode).toBe('time');
    await act(async () => mockPicker!.onValueChange({}, new Date(2026, 11, 13, 6, 45)));

    await waitFor(() => expect(mockDb.settings).toMatchObject({ briefing_time: '06:45' }));
    await waitFor(() => expect(screen.getByText('6:45 AM')).toBeOnTheScreen());
  });

  it('explains a refusal in plain words and asks again from a button', async () => {
    fake.reset();
    fake.askable(true);
    await renderScreen();
    await waitFor(() => expect(screen.getByTestId('notifications-off')).toBeOnTheScreen());
    expect(screen.getByText(/koi reminder nahi aayega\. Baaki app waise hi chalega\./)).toBeOnTheScreen();

    await press('allow-notifications');
    await waitFor(() => expect(screen.queryByTestId('notifications-off')).toBeNull());
    expect(fake.count('requestPermissions')).toBe(1);
  });

  it("opens the phone's settings when Android will not ask again", async () => {
    fake.reset();
    const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    await renderScreen();
    await waitFor(() => expect(screen.getByTestId('notifications-off')).toBeOnTheScreen());

    await press('allow-notifications');

    await waitFor(() => expect(openSettings).toHaveBeenCalledTimes(1));
    expect(fake.count('requestPermissions')).toBe(0);
    // Everything else still works.
    expect(screen.getByTestId('sign-out')).toBeOnTheScreen();
    await press('reminder-water');
    await waitFor(() => expect(mockDb.settings).toMatchObject({ water_reminders: false }));
  });

  it('asks for permission when a reminder is switched on without it', async () => {
    fake.reset();
    fake.askable(false);
    mockDb.settings = { water_goal_ml: 3000, calorie_goal: 2000, water_reminders: false };
    await renderScreen();
    await press('reminder-water');

    await waitFor(() => expect(mockDb.settings).toMatchObject({ water_reminders: true }));
    expect(fake.count('requestPermissions')).toBe(1);
    expect(screen.getByTestId('notifications-off')).toBeOnTheScreen();
  });

  describe('the test button', () => {
    it('sets a reminder one minute ahead and says what to do', async () => {
      await renderScreen();
      const before = Date.now();
      await press('test-reminder');

      await waitFor(() => expect(screen.getByTestId('test-reminder-status')).toHaveTextContent(/1 minute/));
      expect(fake.ids()).toEqual(['test-reminder']);
      const at = new Date(fake.scheduled.get('test-reminder')!.trigger!.date!).getTime();
      expect(at).toBeGreaterThanOrEqual(before + 60_000);
      expect(at).toBeLessThanOrEqual(Date.now() + 60_000);
    });

    it('asks for permission first, and sets it once allowed', async () => {
      fake.reset();
      fake.askable(true);
      await renderScreen();
      await press('test-reminder');

      await waitFor(() => expect(fake.ids()).toEqual(['test-reminder']));
      expect(fake.count('requestPermissions')).toBe(1);
    });

    it('says it could not when permission is refused', async () => {
      fake.reset();
      await renderScreen();
      await press('test-reminder');

      await waitFor(() => expect(screen.getByTestId('test-reminder-status')).toHaveTextContent(/permission/i));
      expect(fake.ids()).toEqual([]);
    });

    it('says so when Android refuses the reminder', async () => {
      jest.spyOn(console, 'warn').mockImplementation(() => {});
      await renderScreen();
      fake.failing.add('schedule');
      await press('test-reminder');

      await waitFor(() => expect(screen.getByTestId('test-reminder-status')).toHaveTextContent(/nahi laga/));
      expect(fake.ids()).toEqual([]);
    });
  });

  it('offers a retry when the reminder settings cannot load, and keeps sign-out', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    mockDb.error = NETWORK_ERROR;
    await renderScreen();

    expect(screen.getByText('Net nahi hai. Reminder settings load nahi hue.')).toBeOnTheScreen();
    expect(screen.queryByTestId('reminder-task')).toBeNull();
    expect(screen.getByTestId('sign-out')).toBeOnTheScreen();

    mockDb.error = null;
    await press('reminders-retry');
    await waitFor(() => expect(checked('reminder-task')).toBe(true));
  });
});
