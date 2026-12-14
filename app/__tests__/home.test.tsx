/** Home as Prince sees it, against in-memory tables. Motion is off, as under reduce-motion. */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import * as Haptics from 'expo-haptics';
import type { PropsWithChildren } from 'react';
import { StyleSheet, View } from 'react-native';

import HomeTab from '../app/(tabs)/index';
import { NETWORK_ERROR, DENIED_ERROR } from '../test-utils/errors';
import { createFakeHabitTables } from '../test-utils/fake-habit-tables';
import { createFakeHealthTables } from '../test-utils/fake-health-tables';
import { createFakeMoneyTables } from '../test-utils/fake-money-tables';
import { createFakeNotesTable } from '../test-utils/fake-notes-table';
import { createFakeTasksTable } from '../test-utils/fake-tasks-table';
import { createFakeTransactionsTable } from '../test-utils/fake-transactions-table';
import { glows } from '../test-utils/glows';
import { setHideAmounts } from '@/lib/privacy';
import { size, space } from '@/theme/theme';

const mockTasks = createFakeTasksTable();
const mockMoney = createFakeTransactionsTable();
const mockNotes = createFakeNotesTable();
const mockHealth = createFakeHealthTables();
const mockHabits = createFakeHabitTables();
const mockBudgets = createFakeMoneyTables();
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
    { index: HomeTab, tasks: Page, money: Page, 'more/health': Page, 'more/notes': Page },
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

describe('the Today card', () => {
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
    // Done of those due today: the gym, out of the gym and the call.
    expect(tasks.getByText('1/2')).toBeOnTheScreen();
    expect(label('task-ring')).toBe('Aaj ke 2 kaam mein se 1 ho gaye');
  });

  it('shows no ring when nothing is due today', async () => {
    mockTasks.add({ title: 'Old', due_at: '2026-12-01T05:00:00Z' });
    await renderHome();

    expect(screen.queryByTestId('task-ring')).toBeNull();
    expect(card('home-tasks').getByText('Old')).toBeOnTheScreen();
  });

  it('keeps a long list short, and says how many more there are', async () => {
    for (let i = 1; i <= 6; i += 1) mockTasks.add({ title: `task ${i}`, due_at: '2026-12-13T05:00:00Z' });
    await renderHome();

    expect(card('home-tasks').getAllByText(/^task \d$/)).toHaveLength(4);
    expect(card('home-tasks').getByText('+2 aur')).toBeOnTheScreen();
  });

  it('has the robot and one calm line when there is nothing to do', async () => {
    // With no habit yet, the habits card would be the one with the robot; unreadable, it is not.
    mockHabits.error = NETWORK_ERROR;
    await renderHome();
    const tasks = card('home-tasks');
    expect(tasks.getByText('Aaj koi kaam nahi.')).toBeOnTheScreen();
    expect(tasks.getByTestId('mascot-happy')).toBeOnTheScreen();
    expect(screen.queryByTestId('task-ring')).toBeNull();
    // One robot on the screen.
    expect(screen.queryAllByTestId(/^mascot-/)).toHaveLength(1);
  });

  it('says so when all of today is done', async () => {
    mockTasks.add({ title: 'Gym', due_at: '2026-12-13T05:00:00Z', done_at: '2026-12-13T06:00:00Z' });
    await renderHome();
    expect(card('home-tasks').getByText('Aaj ke sab kaam ho gaye.')).toBeOnTheScreen();
    expect(card('home-tasks').getByText('1/1')).toBeOnTheScreen();
  });

  it('opens Tasks on tap, with a light haptic', async () => {
    const haptic = jest.spyOn(Haptics, 'performAndroidHapticsAsync').mockResolvedValue();
    await renderHome();
    await press('home-tasks');
    expect(screen).toHavePathname('/tasks');
    expect(haptic).toHaveBeenCalledTimes(1);
  });
});

describe('the Money tile', () => {
  const spend = (occurred_on: string, amount: number) => mockMoney.add({ occurred_on, amount });

  it("shows today's and this month's spending in rupees", async () => {
    spend(TODAY, 120);
    spend(TODAY, 30.5);
    spend('2026-12-01', 1000);
    spend('2026-11-30', 700);
    mockMoney.add({ occurred_on: TODAY, amount: 50_000, kind: 'income', category: 'Salary' });
    await renderHome();

    const money = card('home-money');
    expect(money.getByText('₹150.50')).toBeOnTheScreen();
    expect(money.getByText('₹1,150.50')).toBeOnTheScreen();
  });

  it('draws seven days, each with its day and amount for screen readers', async () => {
    spend(TODAY, 100);
    spend('2026-12-12', 200);
    spend('2026-12-07', 50);
    spend('2026-12-06', 999);
    await renderHome();

    const bars = screen.getAllByTestId(/^spend-bar-/);
    expect(bars.map((bar) => bar.props.accessibilityLabel)).toEqual([
      'Mon, 7 Dec: ₹50',
      'Tue, 8 Dec: ₹0',
      'Wed, 9 Dec: ₹0',
      'Thu, 10 Dec: ₹0',
      'Fri, 11 Dec: ₹0',
      'Sat, 12 Dec: ₹200',
      'Aaj, 13 Dec: ₹100',
    ]);
    expect(bars.every((bar) => bar.props.accessible === true)).toBe(true);
    // Today is told apart by its word too, not only by its colour.
    expect(card('spend-bar-2026-12-13').getByText('Aaj')).toBeOnTheScreen();
    expect(card('spend-bar-2026-12-12').getByText('Sat')).toBeOnTheScreen();

    const height = (day: string) => screen.getByTestId(`spend-fill-${day}`, { includeHiddenElements: true }).props.height;
    expect(Number(height('2026-12-12'))).toBe(72);
    expect(Number(height('2026-12-13'))).toBe(36);
    expect(screen.queryByTestId('spend-fill-2026-12-08', { includeHiddenElements: true })).toBeNull();
  });

  it('says so when there was no spending in those days', async () => {
    await renderHome();
    expect(card('home-money').getByText('Aaj')).toBeOnTheScreen();
    expect(screen.getByText('Pichhle 7 din mein koi kharch nahi.')).toBeOnTheScreen();
    expect(screen.getAllByTestId(/^spend-bar-/)).toHaveLength(7);
    expect(screen.queryAllByTestId(/^spend-fill-/, { includeHiddenElements: true })).toEqual([]);
  });

  it('opens Money from the figures and from the chart', async () => {
    await renderHome();
    await press('home-money');
    expect(screen).toHavePathname('/money');

    await act(async () => void require('expo-router').router.back());
    await press('spend-chart');
    expect(screen).toHavePathname('/money');
  });
});

describe('the Health tile', () => {
  const ring = (testID: string) =>
    Number(screen.getByTestId(`${testID}-arc`, { includeHiddenElements: true }).props.strokeDashoffset);

  it("shows today's water and calories against the goals", async () => {
    mockHealth.addWater({ ml: 1000, logged_at: '2026-12-12T18:40:00Z' });
    mockHealth.addWater({ ml: 250, logged_at: '2026-12-12T18:50:00Z' });
    mockHealth.addWater({ ml: 500, logged_at: '2026-12-12T18:29:00Z' }); // yesterday in India
    mockHealth.addMeal({ calories: 500, logged_at: '2026-12-12T18:45:00Z' });
    await renderHome();

    const health = card('home-health');
    expect(health.getByText('1250')).toBeOnTheScreen();
    expect(health.getByText('/ 3000 ml')).toBeOnTheScreen();
    expect(health.getByText('500')).toBeOnTheScreen();
    expect(health.getByText('/ 2000 kcal')).toBeOnTheScreen();
    expect(health.getByText('Paani')).toBeOnTheScreen();
    expect(health.getByText('Calories')).toBeOnTheScreen();
    expect(label('water-ring')).toBe('Paani: 1250 / 3000 ml');
    expect(label('calorie-ring')).toBe('Calories: 500 / 2000 kcal');
    expect(ring('water-ring')).toBeGreaterThan(0);
  });

  it('stays visibly full over the goal, and says so', async () => {
    mockHealth.addWater({ ml: 5000, logged_at: '2026-12-12T18:40:00Z' });
    mockHealth.addMeal({ calories: 2600, logged_at: '2026-12-12T18:45:00Z' });
    await renderHome();

    expect(ring('water-ring')).toBe(0);
    expect(ring('calorie-ring')).toBe(0);
    expect(card('home-health').getByText('Goal poora')).toBeOnTheScreen();
    expect(card('home-health').getByText('Goal se zyada')).toBeOnTheScreen();
    expect(card('home-health').getByText('5000')).toBeOnTheScreen();
  });

  it('shows empty rings and says nothing is logged yet', async () => {
    await renderHome();
    const health = card('home-health');
    expect(health.getByText('Aaj abhi kuch log nahi hua.')).toBeOnTheScreen();
    expect(screen.queryByTestId('water-ring-arc', { includeHiddenElements: true })).toBeNull();
    expect(label('water-ring')).toBe('Paani: 0 / 3000 ml');
  });

  it('uses the default goals, and says so, when the goals cannot load', async () => {
    mockHealth.failing.add('user_settings');
    await renderHome();
    expect(card('home-health').getByText('/ 3000 ml')).toBeOnTheScreen();
    expect(card('home-health').getByText('Goal load nahi hue, default dikh rahe hain.')).toBeOnTheScreen();
  });

  it('opens Health on tap', async () => {
    await renderHome();
    await press('home-health');
    expect(screen).toHavePathname('/more/health');
  });
});

describe('the Notes tile', () => {
  it('shows the latest two notes', async () => {
    mockNotes.add({ id: 'old', title: 'Old note', updated_at: '2026-01-01T00:00:00Z' });
    mockNotes.add({ id: 'new', title: 'Newest', body: 'its text', updated_at: '2026-12-01T00:00:00Z' });
    mockNotes.add({ id: 'mid', title: '', body: 'only a body', updated_at: '2026-06-01T00:00:00Z' });
    await renderHome();

    const notes = card('home-notes');
    expect(notes.getByText('Newest')).toBeOnTheScreen();
    expect(notes.getByText('its text')).toBeOnTheScreen();
    expect(notes.getByText('only a body')).toBeOnTheScreen();
    expect(notes.queryByText('Old note')).toBeNull();
  });

  it('says so when there are no notes', async () => {
    await renderHome();
    expect(card('home-notes').getByText('Abhi koi note nahi. + se likho.')).toBeOnTheScreen();
  });

  it('opens Notes on tap', async () => {
    await renderHome();
    await press('home-notes');
    expect(screen).toHavePathname('/more/notes');
  });

  it('shows a note just captured with the "+"', async () => {
    await renderHome();
    await press('quick-capture');
    await fireEvent.changeText(screen.getByTestId('capture-text'), 'Buy milk');
    await press('capture-save');
    await waitFor(() => expect(card('home-notes').getByText('Buy milk')).toBeOnTheScreen());
  });
});

describe('loading, errors and offline', () => {
  const CARDS = [
    ['home-tasks', 'tasks', 'Kaam load nahi hue.'],
    ['home-money', 'transactions', 'Kharcha load nahi hua.'],
    ['home-health', 'water_logs', 'Health load nahi hua.'],
    ['home-notes', 'notes', 'Notes load nahi hue.'],
  ] as const;

  const fail = (error: { message: string; code?: string } | null) => {
    mockTasks.error = error;
    mockMoney.error = error;
    mockNotes.error = error;
    mockHealth.error = error;
  };

  it.each(CARDS)('%s shows a loading shape, not zeros, while it waits', async (testID, table) => {
    mockHanging.add(table);
    await renderHome({ settle: false });
    // Only that card waits (the briefing and learning cards, which need it too, apart).
    const cards = /^home-(tasks|money|health|notes)-loading$/;
    await waitFor(() => expect(screen.queryAllByTestId(cards)).toHaveLength(1));
    expect(screen.getByTestId(`${testID}-loading`)).toBeOnTheScreen();
    expect(screen.queryByTestId(testID)).toBeNull();
  });

  it.each(CARDS)('%s says the phone is offline, and retries', async (testID, _table, words) => {
    fail(NETWORK_ERROR);
    await renderHome();
    expect(screen.getByText(`Net nahi hai. ${words}`)).toBeOnTheScreen();

    fail(null);
    await press(`${testID}-retry`);
    await waitFor(() => expect(screen.getByTestId(testID)).toBeOnTheScreen());
    expect(screen.queryByText(`Net nahi hai. ${words}`)).toBeNull();
  });

  it.each(CARDS)('%s does not blame the internet when the server refuses', async (testID, _table, words) => {
    fail(DENIED_ERROR);
    await renderHome();
    expect(card(`${testID}-error`).getByText(new RegExp(`^${words} Server ne mana kar diya`))).toBeOnTheScreen();
    expect(screen.queryByText(/[Ii]nternet|Net nahi/)).toBeNull();
  });

  it('keeps what it had when a pull to refresh fails, and says it is old', async () => {
    mockTasks.add({ title: 'Call bank', due_at: '2026-12-13T11:30:00Z' });
    mockNotes.add({ title: 'Kept' });
    await renderHome();

    fail(NETWORK_ERROR);
    await act(async () => {
      await screen.getByTestId('home-scroll').props.refreshControl.props.onRefresh();
    });

    await waitFor(() =>
      expect(screen.getAllByText('Net nahi hai, purana data dikh raha hai.')).toHaveLength(4),
    );
    expect(card('home-tasks').getByText('Call bank')).toBeOnTheScreen();
    expect(card('home-notes').getByText('Kept')).toBeOnTheScreen();
  });

  it('keeps one glow, on the "+", even with every card failing', async () => {
    fail(NETWORK_ERROR);
    await renderHome();
    expect(glows()).toHaveLength(1);
  });
});

it('keeps the spending chart out from under the "+", so today is never hidden', async () => {
  await renderHome();
  const chart = StyleSheet.flatten(screen.getByTestId('spend-chart').props.style);
  // How far the "+" reaches in from the screen's right edge, against where the chart would end.
  const fabReach = space.lg + size.fab;
  const chartEnd = space.xl /* page */ + space.xl; /* tile */
  expect(chart.paddingRight).toBeGreaterThanOrEqual(fabReach - chartEnd);
});

describe('with amounts hidden', () => {
  afterEach(async () => {
    await act(async () => setHideAmounts(false));
  });

  it('masks the money card and its chart, and says "amount hidden"', async () => {
    mockMoney.add({ occurred_on: TODAY, amount: 1200 });
    await act(async () => setHideAmounts(true));
    await renderHome();

    const money = card('home-money');
    expect(money.queryByText(/₹\s?\d/)).toBeNull();
    expect(money.getAllByText('₹ ••••')).toHaveLength(2);
    expect(money.getAllByLabelText('amount hidden')).toHaveLength(2);
    expect(label(`spend-bar-${TODAY}`)).toBe('Aaj, 13 Dec: amount hidden');
  });
});

describe("the money card's budget line", () => {
  it('says how much of the month budget is used, and keeps the chart', async () => {
    mockMoney.add({ occurred_on: TODAY, amount: 1200 });
    mockBudgets.budget('Overall', 4000);
    await renderHome();

    expect(card('home-money').getByText('30% of budget used')).toBeOnTheScreen();
    expect(screen.getByTestId('spend-chart')).toBeOnTheScreen();
  });

  it('goes past 100%', async () => {
    mockMoney.add({ occurred_on: TODAY, amount: 1200 });
    mockBudgets.budget('Overall', 1000);
    await renderHome();
    expect(card('home-money').getByText('120% of budget used')).toBeOnTheScreen();
  });

  it('is absent with no month budget', async () => {
    mockBudgets.budget('Food', 4000);
    await renderHome();
    expect(screen.queryByText(/of budget used/)).toBeNull();
  });
});

describe('the habits tile', () => {
  it('asks for a first habit, with the only robot on the page', async () => {
    await renderHome();
    expect(card('home-habits').getByText('Pehli habit banao')).toBeOnTheScreen();
    expect(screen.queryByTestId('home-habit-ring')).toBeNull();
    expect(card('home-tasks').queryByTestId(/^mascot-/)).toBeNull();
    expect(screen.queryAllByTestId(/^mascot-/)).toHaveLength(1);
  });

  it('ticks a habit from its chip and keeps the count', async () => {
    mockHabits.addHabit({ id: 'water', name: 'Paani', icon: 'water' });
    mockHabits.addHabit({ id: 'read', name: 'Padhai' });
    mockHabits.addHabit({ id: 'old', name: 'Purani', archived_at: '2026-12-01T00:00:00Z' });
    mockHabits.tick('water', '2026-12-11', '2026-12-12');
    await renderHome();
    expect(screen.getByLabelText('2 din ka streak')).toBeOnTheScreen();
    expect(label('home-habit-ring')).toBe('Aaj 2 mein se 0 habits ho gayi');
    expect(screen.queryByTestId('home-tick-old')).toBeNull();

    await press('home-tick-water');
    await waitFor(() => expect(label('home-habit-ring')).toBe('Aaj 2 mein se 1 habits ho gayi'));
    expect(screen.getByTestId('home-tick-water').props.accessibilityState.checked).toBe(true);
    expect(mockHabits.logs.at(-1)).toMatchObject({ habit_id: 'water', day: TODAY, deleted_at: null });
  });
});

describe('the next bill', () => {
  it('is a chip on the money card, the nearest one first', async () => {
    mockBudgets.bill('Rent', '2026-12-30');
    mockBudgets.bill('Bijli', '2026-12-15');
    await renderHome();
    expect(card('home-money').getByText('Bijli · 2 din mein')).toBeOnTheScreen();
  });

  it('is not there without one', async () => {
    await renderHome();
    expect(screen.queryByTestId('home-next-bill')).not.toBeOnTheScreen();
  });
});
