/** Home as Prince sees it, against in-memory tables. Motion is off, as under reduce-motion. */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import * as Haptics from 'expo-haptics';
import type { PropsWithChildren } from 'react';
import { View } from 'react-native';

import HomeTab from '../app/(tabs)/index';
import { NETWORK_ERROR, DENIED_ERROR } from '../test-utils/errors';
import { createFakeHabitTables } from '../test-utils/fake-habit-tables';
import { createFakeHealthTables } from '../test-utils/fake-health-tables';
import { createFakeMoneyTables } from '../test-utils/fake-money-tables';
import { createFakeNotesTable } from '../test-utils/fake-notes-table';
import { createFakeSuggestionsTable } from '../test-utils/fake-suggestions-table';
import { createFakeTasksTable } from '../test-utils/fake-tasks-table';
import { createFakeTransactionsTable } from '../test-utils/fake-transactions-table';
import { glows } from '../test-utils/glows';
import { setHideAmounts } from '@/lib/privacy';

const mockTasks = createFakeTasksTable();
const mockMoney = createFakeTransactionsTable();
const mockNotes = createFakeNotesTable();
const mockHealth = createFakeHealthTables();
const mockHabits = createFakeHabitTables();
const mockBudgets = createFakeMoneyTables();
const mockSuggestions = createFakeSuggestionsTable();
/** Tables that never answer, to hold a card in its loading state. */
const mockHanging = new Set<string>();

jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: (name: string) => {
      if (mockHanging.has(name)) {
        const query: unknown = new Proxy(
          {},
          { get: (_target, key) => (key === 'then' ? () => {} : () => query) },
        );
        return query;
      }
      if (name === 'tasks') return mockTasks.from(name);
      if (name === 'transactions') return mockMoney.from(name);
      if (name === 'notes') return mockNotes.from(name);
      if (name === 'budgets' || name === 'bills') return mockBudgets.from(name);
      if (name === 'habits' || name === 'habit_logs') return mockHabits.from(name);
      if (name === 'suggestions') return mockSuggestions.from(name);
      return mockHealth.from(name);
    },
  },
}));

// The news card waits on the AI; it has its own tests (news.test.tsx). Here it has loaded, empty.
jest.mock('@/features/news/queries', () => ({
  useNews: () => ({
    query: { data: { items: [] }, isError: false, refetch: () => {} },
    refresh: { isPending: false, isError: false, mutate: () => {} },
  }),
}));

// The first test compiles the screen, which takes longer than 5 s on a cold Jest cache.
jest.setTimeout(30_000);

// 00:30 IST on Sunday 13 December: still the 12th in UTC.
const NOW = new Date('2026-12-12T19:00:00Z');
const TODAY = '2026-12-13';

let client: QueryClient;

const Page = () => <View />;
const press = async (testID: string) => {
  await fireEvent.press(screen.getByTestId(testID));
};
const card = (testID: string) => within(screen.getByTestId(testID));
const label = (testID: string) => screen.getByTestId(testID).props.accessibilityLabel;

async function renderHome({ settle = true } = {}) {
  await renderRouter(
    {
      index: HomeTab,
      tasks: Page,
      money: Page,
      'more/focus': Page,
      'more/habits': Page,
      'more/health': Page,
      'more/learn': Page,
      'more/news': Page,
      'more/notes': Page,
      'more/settings': Page,
      'more/suggestions': Page,
      'more/water': Page,
    },
    {
      wrapper: ({ children }: PropsWithChildren) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    },
  );
  if (settle) await waitFor(() => expect(screen.queryAllByTestId(/-loading$/)).toEqual([]));
}

beforeEach(() => {
  mockTasks.reset();
  mockMoney.reset();
  mockNotes.reset();
  mockHealth.reset();
  mockHabits.reset();
  mockBudgets.reset();
  mockSuggestions.reset();
  mockHanging.clear();
  jest.useFakeTimers({ now: NOW });
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
});

afterEach(() => {
  client.clear();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('the greeting', () => {
  it("shows India's date and a greeting for its hour", async () => {
    await renderHome();
    expect(screen.getByRole('header', { name: 'Namaste' })).toBeOnTheScreen();
    expect(screen.getByText('Sunday, 13 December')).toBeOnTheScreen();
  });

  it('changes as the hour passes while the screen stays open', async () => {
    jest.setSystemTime(new Date('2026-12-12T23:29:30Z')); // 04:59:30 IST
    await renderHome();
    expect(screen.getByText('Namaste')).toBeOnTheScreen();

    await act(async () => void jest.advanceTimersByTime(60_000));
    expect(screen.getByText('Good morning')).toBeOnTheScreen();
  });
});

const back = () => act(async () => void require('expo-router').router.back());

describe('the header', () => {
  it('searches tasks or notes', async () => {
    await renderHome();
    await press('home-search');
    await press('search-tasks');
    expect(screen).toHavePathname('/tasks');

    await back();
    await press('home-search');
    await press('search-notes');
    expect(screen).toHavePathname('/more/notes');
  });

  it('opens the reminder settings from the bell', async () => {
    await renderHome();
    await press('home-bell');
    expect(screen).toHavePathname('/more/settings');
  });
});

describe('the week strip', () => {
  it('runs Monday to Sunday, with today chosen and a dot where work is open', async () => {
    mockTasks.add({ title: 'Call bank', due_at: '2026-12-10T05:00:00Z' });
    await renderHome();

    const cells = screen.getAllByTestId(/^home-week-/).map((cell) => cell.props.testID.slice(10));
    expect(cells).toEqual(['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', TODAY]);
    expect(screen.getByTestId(`home-week-${TODAY}`).props.accessibilityState.selected).toBe(true);
    expect(label('home-week-2026-12-10')).toBe('Thu 10 Dec 2026, kaam baaki');
    expect(label('home-week-2026-12-11')).toBe('Fri 11 Dec 2026');
  });

  it("shows the tapped day's tasks, and today's again", async () => {
    mockTasks.add({ title: 'Kal ka', due_at: '2026-12-12T05:00:00Z', done_at: '2026-12-12T06:00:00Z' });
    mockTasks.add({ title: 'Aaj ka', due_at: '2026-12-13T05:00:00Z' });
    await renderHome();

    await press('home-week-2026-12-12');
    expect(card('home-tasks').getByRole('header', { name: 'Beete kal ke kaam' })).toBeOnTheScreen();
    expect(card('home-tasks').getByText('Kal ka')).toBeOnTheScreen();
    expect(card('home-tasks').queryByText('Aaj ka')).toBeNull();

    await press('home-week-2026-12-09');
    expect(card('home-tasks').getByRole('header', { name: 'Wednesday ke kaam' })).toBeOnTheScreen();
    expect(card('home-tasks').getByText('Is din koi kaam nahi.')).toBeOnTheScreen();

    await press(`home-week-${TODAY}`);
    expect(card('home-tasks').getByRole('header', { name: 'Aaj ke kaam' })).toBeOnTheScreen();
    expect(card('home-tasks').getByText('Aaj ka')).toBeOnTheScreen();
  });
});

describe('the tasks card', () => {
  it('shows open tasks due today and overdue ones, marked in words', async () => {
    mockTasks.add({ title: 'Call bank', due_at: '2026-12-13T11:30:00Z' });
    mockTasks.add({ title: 'Pay rent', due_at: '2026-12-12T18:29:00Z' }); // 23:59 yesterday
    mockTasks.add({ title: 'Gym', due_at: '2026-12-12T18:30:00Z', done_at: '2026-12-12T18:45:00Z' });
    mockTasks.add({ title: 'Next week', due_at: '2026-12-20T05:00:00Z' });
    mockTasks.add({ title: 'Someday' });
    mockTasks.add({ title: 'Removed', due_at: '2026-12-13T05:00:00Z', deleted_at: '2026-12-12T00:00:00Z' });
    await renderHome();

    const tasks = card('home-tasks');
    expect(tasks.getByText('Call bank')).toBeOnTheScreen();
    expect(tasks.getByText('Today, 5:00 PM')).toBeOnTheScreen();
    expect(tasks.getByText('Pay rent')).toBeOnTheScreen();
    expect(tasks.getByText('Overdue · 12 Dec, 11:59 PM')).toBeOnTheScreen();
    for (const hidden of ['Gym', 'Next week', 'Someday', 'Removed']) {
      expect(tasks.queryByText(hidden)).toBeNull();
    }
    expect(tasks.getByText('2 baaki · 1 overdue')).toBeOnTheScreen();
  });

  it('shows the first three, and says how many more there are', async () => {
    for (let i = 1; i <= 5; i += 1) mockTasks.add({ title: `task ${i}`, due_at: '2026-12-13T05:00:00Z' });
    await renderHome();

    expect(card('home-tasks').getAllByText(/^task \d$/)).toHaveLength(3);
    await press('home-tasks-more');
    expect(screen).toHavePathname('/tasks');
  });

  it('ticks a task in place', async () => {
    const task = mockTasks.add({ title: 'Gym', due_at: '2026-12-13T05:00:00Z' });
    await renderHome();
    await press(`home-task-tick-${task.id}`);

    await waitFor(() => expect(card('home-tasks').getByText('Aaj ke sab kaam ho gaye.')).toBeOnTheScreen());
    expect(mockTasks.rows[0].done_at).not.toBeNull();
    expect(screen).toHavePathname('/');
  });

  it('moves a repeating task on, and can take it back', async () => {
    const due = '2026-12-13T05:00:00.000Z';
    const task = mockTasks.add({ title: 'Dawai', due_at: due, repeat_rule: 'daily' } as { title: string; due_at: string });
    await renderHome();
    await press(`home-task-tick-${task.id}`);

    await waitFor(() => expect(card('home-tasks').getByText(/Agli baar: Tomorrow/)).toBeOnTheScreen());
    await press('home-undo-repeat');
    await waitFor(() => expect(mockTasks.rows[0].due_at).toBe(due));
  });

  it('has the robot and one calm line when there is nothing to do', async () => {
    await renderHome();
    const tasks = card('home-tasks');
    expect(tasks.getByText('Aaj koi kaam nahi.')).toBeOnTheScreen();
    expect(tasks.getByTestId('mascot-happy')).toBeOnTheScreen();
    // One robot on the screen.
    expect(screen.queryAllByTestId(/^mascot-/)).toHaveLength(1);
  });

  it('opens Tasks from its head, and a new task from "+"', async () => {
    const haptic = jest.spyOn(Haptics, 'performAndroidHapticsAsync').mockResolvedValue();
    await renderHome();
    await press('home-tasks-open');
    expect(screen).toHavePathname('/tasks');
    expect(haptic).toHaveBeenCalled();

    await back();
    await press('home-add-task');
    expect(screen).toHavePathname('/tasks');
    expect(screen).toHaveSearchParams({ new: '1' });
  });

  it('gives "+" the day picked in the strip', async () => {
    await renderHome();
    await press('home-week-2026-12-11');
    await press('home-add-task');
    expect(screen).toHaveSearchParams({ new: '1', day: '2026-12-11' });
  });
});

describe('the three figures', () => {
  const spend = (occurred_on: string, amount: number) => mockMoney.add({ occurred_on, amount });

  it('shows tasks left, today’s spending and water, each with a bar', async () => {
    mockTasks.add({ title: 'Call bank', due_at: '2026-12-13T11:30:00Z' });
    mockTasks.add({ title: 'Gym', due_at: '2026-12-13T05:00:00Z', done_at: '2026-12-13T06:00:00Z' });
    spend(TODAY, 120);
    spend(TODAY, 30.5);
    spend('2026-11-30', 700);
    mockMoney.add({ occurred_on: TODAY, amount: 50_000, kind: 'income', category: 'Salary' });
    mockHealth.addWater({ ml: 1000, logged_at: '2026-12-12T18:40:00Z' });
    mockHealth.addWater({ ml: 500, logged_at: '2026-12-12T18:29:00Z' }); // yesterday in India
    await renderHome();

    expect(card('brief-tasks').getByText('1')).toBeOnTheScreen();
    expect(card('brief-tasks').getByText('1/2 ho gaye')).toBeOnTheScreen();
    expect(card('brief-money').getByText('₹150.50')).toBeOnTheScreen();
    expect(card('brief-water').getByText('33%')).toBeOnTheScreen();
    expect(card('brief-water').getByText('1000 / 3000 ml')).toBeOnTheScreen();
    expect(screen.getByTestId('brief-water-bar').props.accessibilityValue.now).toBe(33);
  });

  it('measures the month against its budget', async () => {
    spend(TODAY, 1200);
    mockBudgets.budget('Overall', 4000);
    await renderHome();

    expect(card('brief-money').getByText('30% of budget used')).toBeOnTheScreen();
    expect(screen.getByTestId('brief-money-bar').props.accessibilityValue.now).toBe(30);
  });

  it('says nothing of a budget when there is no month budget', async () => {
    mockBudgets.budget('Food', 4000);
    await renderHome();
    expect(screen.queryByText(/of budget used/)).toBeNull();
  });

  it('uses the default water goal, and says so, when the goals cannot load', async () => {
    mockHealth.failing.add('user_settings');
    await renderHome();
    expect(card('brief-water').getByText('0 / 3000 ml (default goal)')).toBeOnTheScreen();
  });

  it.each([
    ['brief-tasks', '/tasks'],
    ['brief-money', '/money'],
    ['brief-water', '/more/water'],
  ])('%s opens %s', async (testID, path) => {
    await renderHome();
    await press(testID);
    expect(screen).toHavePathname(path);
  });
});

describe('the four chips', () => {
  it('shows habits, calories against the target and waiting suggestions', async () => {
    mockHabits.addHabit({ id: 'water', name: 'Paani' });
    mockHabits.addHabit({ id: 'read', name: 'Padhai' });
    mockHabits.tick('water', TODAY);
    mockHealth.addMeal({ calories: 500, logged_at: '2026-12-12T18:45:00Z' });
    mockSuggestions.rows.suggestions.push(
      ...['s1', 's2'].map((id) => ({ id, source_kind: 'mail', source_ref: id, title: 'Bill bharo', noticed_at: '2026-12-12T00:00:00Z', status: 'new', deleted_at: null })),
    );
    await renderHome();

    expect(card('home-chip-habits').getByText('Habits 1/2')).toBeOnTheScreen();
    expect(card('home-chip-health').getByText('Health 500/2000 kcal')).toBeOnTheScreen();
    await waitFor(() => expect(screen.getByTestId('home-chip-suggestions-badge')).toBeOnTheScreen());
  });

  it('has no badge with nothing waiting', async () => {
    await renderHome();
    expect(screen.queryByTestId('home-chip-suggestions-badge')).toBeNull();
  });

  it.each([
    ['home-chip-habits', '/more/habits'],
    ['home-chip-health', '/more/health'],
    ['home-chip-learn', '/more/learn'],
    ['home-chip-suggestions', '/more/suggestions'],
  ])('%s opens %s', async (testID, path) => {
    await renderHome();
    await press(testID);
    expect(screen).toHavePathname(path);
  });
});

describe('the next bill', () => {
  it('is a chip, the nearest one first, that opens Money', async () => {
    mockBudgets.bill('Rent', '2026-12-30');
    mockBudgets.bill('Bijli', '2026-12-15');
    await renderHome();
    expect(card('home-next-bill').getByText('Bijli · 2 din mein')).toBeOnTheScreen();
    await press('home-next-bill');
    expect(screen).toHavePathname('/money');
  });

  it('is not there without one', async () => {
    await renderHome();
    expect(screen.queryByTestId('home-next-bill')).not.toBeOnTheScreen();
  });
});

describe('quick actions', () => {
  it.each([
    ['quick-focus', '/more/focus'],
    ['quick-task', '/tasks'],
    ['quick-expense', '/money'],
    ['quick-water', '/more/water'],
  ])('%s opens %s', async (testID, path) => {
    await renderHome();
    await press(testID);
    expect(screen).toHavePathname(path);
  });

  it('writes a note from "Add Note", in the same box as the "+"', async () => {
    await renderHome();
    await press('quick-note');
    await fireEvent.changeText(screen.getByTestId('capture-text'), 'Buy milk');
    await press('capture-save');
    await waitFor(() => expect(screen.queryByTestId('capture-text')).toBeNull());
    expect(mockNotes.rows.map((row) => row.title)).toEqual(['Buy milk']);
  });
});

describe('loading, errors and offline', () => {
  const fail = (error: { message: string; code?: string } | null) => {
    mockTasks.error = error;
    mockMoney.error = error;
    mockNotes.error = error;
    mockHealth.error = error;
  };

  it.each([
    ['tasks', ['home-tasks-loading', 'brief-tasks-loading']],
    ['transactions', ['brief-money-loading']],
    ['water_logs', ['brief-water-loading']],
  ])('shows loading shapes, not zeros, while %s have not come', async (table, shapes) => {
    mockHanging.add(table);
    await renderHome({ settle: false });
    await waitFor(() => expect(screen.getByTestId('home-chip-habits')).toBeOnTheScreen());
    for (const shape of shapes) await waitFor(() => expect(screen.getByTestId(shape)).toBeOnTheScreen());
    expect(screen.queryByTestId(shapes.at(-1)!.replace('-loading', ''))).toBeNull();
  });

  it('says the phone is offline, and retries', async () => {
    fail(NETWORK_ERROR);
    await renderHome();
    expect(screen.getByText('Net nahi hai. Kaam load nahi hue.')).toBeOnTheScreen();
    expect(screen.getByText('Net nahi hai. Aaj ke figures load nahi hue.')).toBeOnTheScreen();

    fail(null);
    await press('home-tasks-retry');
    await press('home-stats-retry');
    await waitFor(() => expect(screen.getByTestId('brief-money')).toBeOnTheScreen());
    expect(screen.getByTestId('home-tasks')).toBeOnTheScreen();
    expect(screen.queryByText(/Kaam load nahi|figures load nahi/)).toBeNull();
  });

  it('does not blame the internet when the server refuses', async () => {
    fail(DENIED_ERROR);
    await renderHome();
    expect(card('home-tasks-error').getByText(/^Kaam load nahi hue\. Server ne mana kar diya/)).toBeOnTheScreen();
    expect(card('home-stats-error').getByText(/Server ne mana kar diya/)).toBeOnTheScreen();
    expect(screen.queryByText(/[Ii]nternet|Net nahi/)).toBeNull();
  });

  it('keeps what it had when a pull to refresh fails, and says it is old', async () => {
    mockTasks.add({ title: 'Call bank', due_at: '2026-12-13T11:30:00Z' });
    await renderHome();

    fail(NETWORK_ERROR);
    await act(async () => {
      await screen.getByTestId('home-scroll').props.refreshControl.props.onRefresh();
    });

    await waitFor(() =>
      expect(screen.getAllByText('Net nahi hai, purana data dikh raha hai.')).toHaveLength(2),
    );
    expect(card('home-tasks').getByText('Call bank')).toBeOnTheScreen();
  });

  it('keeps one glow, on the "+", even with every card failing', async () => {
    fail(NETWORK_ERROR);
    await renderHome();
    expect(glows()).toHaveLength(1);
  });
});

describe('with amounts hidden', () => {
  afterEach(async () => {
    await act(async () => setHideAmounts(false));
  });

  it('masks today’s spending, and says "amount hidden"', async () => {
    mockMoney.add({ occurred_on: TODAY, amount: 1200 });
    await act(async () => setHideAmounts(true));
    await renderHome();

    expect(card('brief-money').queryByText(/₹\s?\d/)).toBeNull();
    expect(card('brief-money').getByText('₹ ••••')).toBeOnTheScreen();
    expect(label('brief-money')).toContain('amount hidden');
  });
});
