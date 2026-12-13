/** Settings as Prince uses it: the daily goals, against an in-memory table. No network. */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import type { PropsWithChildren } from 'react';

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
}

beforeEach(() => {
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
