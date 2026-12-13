/** The Habits screen as Prince uses it, against in-memory tables. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import type { PropsWithChildren } from 'react';
import { BackHandler } from 'react-native';

import HabitsRoute from '../app/more/habits';
import { LINES } from '@/features/habits/motivation';
import { NETWORK_ERROR } from '../test-utils/errors';
import { createFakeHabitTables } from '../test-utils/fake-habit-tables';
import { glows } from '../test-utils/glows';

const mockTables = createFakeHabitTables();
jest.mock('@/lib/supabase', () => ({
  supabase: { from: (name: string) => mockTables.from(name) },
}));
jest.mock('@expo/ui/community/datetime-picker', () => ({ __esModule: true, default: () => null }));

jest.setTimeout(30_000);

// 10:00 IST on 14 December 2026.
const NOW = new Date('2026-12-14T04:30:00Z');
const TODAY = '2026-12-14';

let client: QueryClient;
let back: (() => boolean | null | undefined)[];

const press = async (testID: string) => {
  await fireEvent.press(screen.getByTestId(testID));
};
const liveTicks = () => mockTables.logs.filter((row) => row.deleted_at === null);

async function renderScreen() {
  await renderRouter(
    { index: HabitsRoute },
    {
      wrapper: ({ children }: PropsWithChildren) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    },
  );
  await waitFor(() => expect(screen.getByTestId('add-habit')).toBeOnTheScreen());
}

beforeEach(async () => {
  mockTables.reset();
  await AsyncStorage.clear();
  jest.useFakeTimers({ now: NOW });
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
  back = [];
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
    back.push(handler as () => boolean);
    return { remove: () => void back.splice(back.indexOf(handler as () => boolean), 1) };
  });
});

afterEach(() => {
  client.clear();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it('invites a first habit and saves it with its icon', async () => {
  await renderScreen();
  expect(screen.getByText('Pehli habit banao.')).toBeOnTheScreen();

  await press('add-habit');
  await fireEvent.changeText(screen.getByTestId('habit-name'), '  Paani  ');
  await press('icon-water');
  await press('habit-save');

  await waitFor(() => expect(screen.queryByTestId('habit-form')).toBeNull());
  expect(mockTables.habits).toHaveLength(1);
  expect(mockTables.habits[0]).toMatchObject({ name: 'Paani', icon: 'water', remind_time: null });
  await waitFor(() => expect(screen.getByText('Paani')).toBeOnTheScreen());
});

it('ticks and unticks today on the same row', async () => {
  mockTables.addHabit({ id: 'read', name: 'Padhai' });
  mockTables.tick('read', '2026-12-12', '2026-12-13');
  await renderScreen();
  expect(screen.getByLabelText('Sabse lamba chalta streak: 2 din')).toBeOnTheScreen();
  expect(screen.getByTestId('today-ring').props.accessibilityLabel).toBe('Aaj 1 mein se 0 habits ho gayi');

  await press('tick-read');
  await waitFor(() => expect(liveTicks()).toHaveLength(3));
  expect(screen.getByLabelText('Padhai, 3 din ka streak')).toBeOnTheScreen();
  // The third day in a row has its own praise.
  expect(LINES.milestone3).toContain(screen.getByTestId('motivation').props.children);

  await press('tick-read');
  await waitFor(() => expect(liveTicks()).toHaveLength(2));
  await waitFor(() => expect(screen.getByTestId('tick-read').props.accessibilityState.checked).toBe(false));
  expect(mockTables.logs.filter((row) => row.day === TODAY)).toHaveLength(1);

  await press('tick-read');
  await waitFor(() => expect(liveTicks()).toHaveLength(3));
  expect(mockTables.logs.filter((row) => row.day === TODAY)).toHaveLength(1);
});

it('puts a tick back when it cannot be saved, and says so', async () => {
  mockTables.addHabit({ id: 'read', name: 'Padhai' });
  await renderScreen();
  mockTables.error = NETWORK_ERROR;

  await press('tick-read');
  await waitFor(() => expect(screen.getByText(/Change save nahi hua/)).toBeOnTheScreen());
  expect(screen.getByTestId('tick-read').props.accessibilityState.checked).toBe(false);
});

it('remembers that today was celebrated, and shows no burst without motion', async () => {
  mockTables.addHabit({ id: 'read', name: 'Padhai' });
  await renderScreen();

  await press('tick-read');
  await waitFor(async () => expect(await AsyncStorage.getItem('habits.celebrated')).toBe(TODAY));
  expect(screen.queryByTestId('celebration')).toBeNull();
});

it('opens a habit with its calendar, figures and badges, and back closes it', async () => {
  mockTables.addHabit({ id: 'run', name: 'Daud', created_at: '2026-11-20T04:00:00Z' });
  mockTables.tick('run', ...[8, 9, 10, 11, 12, 13, 14].map((day) => `2026-12-${String(day).padStart(2, '0')}`));
  await renderScreen();

  await press('habit-run');
  expect(screen.getByTestId('habit-detail')).toBeOnTheScreen();
  expect(screen.getByTestId('month-ring').props.accessibilityLabel).toBe('December 2026: 14 mein se 7 din');
  expect(within(screen.getByTestId('habit-best')).getByText('7')).toBeOnTheScreen();
  expect(within(screen.getByTestId('habit-total')).getByText('7')).toBeOnTheScreen();
  expect(screen.getByTestId('day-2026-12-14').props.accessibilityLabel).toBe('14 December 2026, kiya');
  expect(screen.getByLabelText('7 din ka badge, mil gaya')).toBeOnTheScreen();
  expect(screen.getByLabelText('21 din ka badge, abhi baaki')).toBeOnTheScreen();
  // One earned badge, one glow.
  expect(glows()).toHaveLength(1);

  await press('month-back');
  expect(screen.getByTestId('day-2026-11-30')).toBeOnTheScreen();

  await act(async () => void back.at(-1)?.());
  expect(screen.queryByTestId('habit-detail')).toBeNull();
});

it('archives a habit and brings it back', async () => {
  mockTables.addHabit({ id: 'run', name: 'Daud' });
  await renderScreen();

  await press('habit-run');
  await press('habit-archive');
  await waitFor(() => expect(screen.getByTestId('restore-habit-run')).toBeOnTheScreen());
  expect(screen.queryByTestId('tick-run')).toBeNull();

  await press('restore-habit-run');
  await waitFor(() => expect(screen.getByTestId('tick-run')).toBeOnTheScreen());
});

it('offers a retry when the habits cannot be read', async () => {
  mockTables.error = NETWORK_ERROR;
  await renderRouter(
    { index: HabitsRoute },
    {
      wrapper: ({ children }: PropsWithChildren) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    },
  );
  await waitFor(() => expect(screen.getByTestId('habits-retry')).toBeOnTheScreen());
});
