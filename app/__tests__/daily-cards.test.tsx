/** The briefing and learning cards on Home, against in-memory tables and a fake AI. */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import * as Haptics from 'expo-haptics';
import type { PropsWithChildren } from 'react';
import { View } from 'react-native';

import { topicIcon } from '@/features/daily/LearnCard';
import { LearnScreen } from '@/features/daily/LearnScreen';
import { forgetSavedCards } from '@/features/daily/savedCards';
import { CoinsIcon, CpuIcon, LightbulbIcon } from '@/components/ui/icons';
import { AiOfflineError, AiQuotaError, AiUnavailableError } from '@/lib/ai';
import { setHideAmounts } from '@/lib/privacy';

import HomeTab from '../app/(tabs)/index';
import { createFakeDailyDb } from '../test-utils/fake-daily-db';
import { createFakeHabitTables } from '../test-utils/fake-habit-tables';
import { createFakeHealthTables } from '../test-utils/fake-health-tables';
import { createFakeMoneyTables } from '../test-utils/fake-money-tables';
import { createFakeNotesTable } from '../test-utils/fake-notes-table';
import { createFakeTasksTable } from '../test-utils/fake-tasks-table';
import { createFakeTransactionsTable } from '../test-utils/fake-transactions-table';

jest.setTimeout(30_000);

const mockTasks = createFakeTasksTable();
const mockMoney = createFakeTransactionsTable();
const mockNotes = createFakeNotesTable();
const mockHealth = createFakeHealthTables();
const mockHabits = createFakeHabitTables();
const mockBudgets = createFakeMoneyTables();
const mockDaily = createFakeDailyDb();
/** `user_settings` is asked for goals (health) and for interests (the learning card). */
let mockInterestsAsked = false;

jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: (name: string) => {
      if (name === 'tasks') return mockTasks.from(name);
      if (name === 'transactions') return mockMoney.from(name);
      if (name === 'notes') return mockNotes.from(name);
      if (name === 'budgets') return mockBudgets.from(name);
      if (name === 'daily_cache') return mockDaily.from(name);
      if (name === 'user_settings') {
        const health = mockHealth.from(name);
        return {
          ...health,
          select: (columns: string) => {
            if (columns !== 'interests') return health.select(columns);
            mockInterestsAsked = true;
            return mockDaily.from(name).select();
          },
        };
      }
      if (name === 'habits' || name === 'habit_logs') return mockHabits.from(name);
      return mockHealth.from(name);
    },
  },
}));

const mockCallAi = jest.fn();
jest.mock('@/lib/ai', () => ({
  ...jest.requireActual('@/lib/ai'),
  callAi: (...args: unknown[]) => mockCallAi(...args),
}));

// 12:00 IST on Monday 14 December 2026.
const NOW = new Date('2026-12-14T06:30:00Z');
const TODAY = '2026-12-14';
const BRIEFING = { lines: ['Aaj bank wala kaam pehle.', 'Kal ₹900 khane pe gaya.'], nudge: 'Ek glass paani piyo.' };
const CARD = { topic: 'money', title: 'Compound interest', lines: ['Byaaj par byaaj.', 'Jaldi shuru karo.'] };
const NEXT = { topic: 'technology', title: 'Cache kya hai', lines: ['Paas mein rakhi copy.', 'Isliye tez.'] };

const NEWS = { items: [{ line: 'Ek khabar', source: 'The Hindu', link: 'https://news.example/1', title: 'Headline' }] };

type Replies = { briefing?: unknown[]; learning_card?: unknown[]; news_digest?: unknown[] };
/** Each task's answers in turn; the last one repeats. */
function ai({ briefing = [BRIEFING], learning_card = [CARD], news_digest = [NEWS] }: Replies = {}) {
  const queues: Record<string, unknown[]> = {
    briefing: [...briefing],
    learning_card: [...learning_card],
    news_digest: [...news_digest],
  };
  mockCallAi.mockImplementation(async (task: string, _input, validate) => {
    const queue = queues[task];
    const reply = queue.length > 1 ? queue.shift() : queue[0];
    if (reply instanceof Error) throw reply;
    return validate(reply);
  });
}
const sent = (task: string) => mockCallAi.mock.calls.filter(([name]) => name === task).map(([, input]) => input);

let client: QueryClient;
const Page = () => <View />;

beforeEach(() => {
  forgetSavedCards();
  mockTasks.reset();
  mockMoney.reset();
  mockNotes.reset();
  mockHealth.reset();
  mockHabits.reset();
  mockBudgets.reset();
  mockDaily.reset();
  mockCallAi.mockReset();
  mockInterestsAsked = false;
  jest.useFakeTimers({ now: NOW });
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
});

afterEach(() => {
  client.clear();
  setHideAmounts(false);
  jest.restoreAllMocks();
  jest.useRealTimers();
});

const wrapper = ({ children }: PropsWithChildren) => (
  <QueryClientProvider client={client}>{children}</QueryClientProvider>
);
const renderHome = () =>
  renderRouter({ index: HomeTab, tasks: Page, money: Page, 'more/health': Page, 'more/notes': Page, 'more/water': Page }, { wrapper });
const settled = () => waitFor(() => expect(screen.queryAllByTestId(/-loading$/)).toEqual([]));
const briefing = () => within(screen.getByTestId('home-briefing'));
const learn = () => within(screen.getByTestId('home-learn'));
const press = async (testID: string) => {
  await fireEvent.press(screen.getByTestId(testID));
};
const someDay = () => {
  mockTasks.add({ title: 'Bank', due_at: '2026-12-14T11:30:00Z' });
  mockTasks.add({ title: 'Gym', due_at: '2026-12-14T05:00:00Z', done_at: '2026-12-14T05:30:00Z' });
  mockMoney.add({ occurred_on: '2026-12-13', amount: 200 });
  mockMoney.add({ occurred_on: TODAY, amount: 100 });
  mockHealth.water.push({ id: 'w', ml: 750, logged_at: '2026-12-14T03:00:00Z', deleted_at: null });
};

describe('the briefing card', () => {
  it('shows a skeleton, then the sentences and the nudge, under the day part', async () => {
    someDay();
    let answer: (value: unknown) => void = () => {};
    mockCallAi.mockImplementation(async (task: string, _input, validate) =>
      validate(task === 'briefing' ? await new Promise((resolve) => (answer = resolve)) : CARD),
    );
    await renderHome();

    expect(await screen.findByTestId('home-briefing-loading')).toBeOnTheScreen();
    expect(briefing().getByRole('header', { name: 'Dopahar ki briefing' })).toBeOnTheScreen();

    await waitFor(() => expect(sent('briefing')).toHaveLength(1));
    answer(BRIEFING);
    expect(await briefing().findByText(BRIEFING.lines[0])).toBeOnTheScreen();
    expect(briefing().getByText(BRIEFING.nudge)).toBeOnTheScreen();
    // Never cut off, however large the font.
    expect(briefing().getByText(BRIEFING.lines[0]).props.numberOfLines).toBeUndefined();
    expect(sent('briefing')[0]).toMatchObject({ today: TODAY, tasks: { today: ['Bank'] } });
    expect(mockDaily.rows).toContainEqual({ kind: 'briefing', day: TODAY, payload: BRIEFING });
  });

  it('has three live figures that open their screens', async () => {
    someDay();
    ai();
    await renderHome();
    await settled();

    const chip = (id: string) => within(screen.getByTestId(id));
    expect(chip('brief-tasks').getByText('1')).toBeOnTheScreen();
    expect(chip('brief-money').getByText('₹100')).toBeOnTheScreen();
    // Half of a usual day (₹200): said in words, not by colour.
    expect(chip('brief-money').getByText('usual se kam')).toBeOnTheScreen();
    expect(chip('brief-water').getByText('25%')).toBeOnTheScreen();

    await press('brief-money');
    expect(screen).toHavePathname('/money');
  });

  it.each([
    ['brief-tasks', '/tasks'],
    ['brief-water', '/more/water'],
  ])('%s opens %s', async (id, path) => {
    someDay();
    ai();
    await renderHome();
    await settled();
    await press(id);
    expect(screen).toHavePathname(path);
  });

  it('is made once a day, and again on refresh, with a light tap', async () => {
    someDay();
    mockDaily.rows.push({ kind: 'briefing', day: TODAY, payload: BRIEFING });
    ai({ briefing: [{ lines: ['Nayi baat.'], nudge: 'Chalo.' }] });
    const haptic = jest.spyOn(Haptics, 'performAndroidHapticsAsync').mockResolvedValue();
    await renderHome();
    await settled();
    expect(briefing().getByText(BRIEFING.lines[0])).toBeOnTheScreen();
    expect(sent('briefing')).toEqual([]);

    await press('briefing-refresh');
    expect(await briefing().findByText('Nayi baat.')).toBeOnTheScreen();
    expect(sent('briefing')).toHaveLength(1);
    expect(haptic).toHaveBeenCalled();
  });

  it('keeps the old words when a refresh fails, and says so', async () => {
    someDay();
    mockDaily.rows.push({ kind: 'briefing', day: TODAY, payload: BRIEFING });
    ai({ briefing: [new AiQuotaError()] });
    await renderHome();
    await settled();

    await press('briefing-refresh');
    expect(await briefing().findByText(/Nayi briefing nahi bani\. Aaj ki AI limit/)).toBeOnTheScreen();
    expect(briefing().getByText(BRIEFING.lines[0])).toBeOnTheScreen();
  });

  it('says there is nothing today without spending an AI call', async () => {
    ai();
    await renderHome();
    await settled();

    expect(briefing().getByText('Aaj kuch nahi hai.')).toBeOnTheScreen();
    expect(screen.queryByTestId('briefing-refresh')).toBeNull();
    expect(sent('briefing')).toEqual([]);
  });

  it('shows the robot and "Dobara try karo" when it fails, and only one robot', async () => {
    ai({ briefing: [new AiUnavailableError(), BRIEFING] });
    // Money but no open task: the Today card would have the robot too.
    mockMoney.add({ occurred_on: TODAY, amount: 100 });
    await renderHome();
    await settled();

    expect(briefing().getByTestId('mascot-thinking')).toBeOnTheScreen();
    expect(screen.queryAllByTestId(/^mascot-/)).toHaveLength(1);
    // The chips do not need the AI.
    expect(screen.getByTestId('brief-tasks')).toBeOnTheScreen();

    await press('home-briefing-retry');
    expect(await briefing().findByText(BRIEFING.lines[0])).toBeOnTheScreen();
    await waitFor(() => expect(screen.getByTestId('mascot-happy')).toBeOnTheScreen());
  });

  it('says when there is no internet', async () => {
    someDay();
    ai({ briefing: [new AiOfflineError()] });
    await renderHome();
    await settled();

    expect(briefing().getByText(/Internet nahi hai/)).toBeOnTheScreen();
    expect(briefing().getByTestId('mascot-sleepy')).toBeOnTheScreen();
    expect(briefing().getByText('Dobara try karo')).toBeOnTheScreen();
  });

  it('hides amounts in the sentences and on the chip when asked to', async () => {
    someDay();
    ai();
    setHideAmounts(true);
    await renderHome();
    await settled();

    expect(briefing().getByText('Kal ₹ •••• khane pe gaya.')).toBeOnTheScreen();
    expect(briefing().queryByText(/₹900|₹100/)).toBeNull();
  });
});

describe('the learning card', () => {
  it('shows the day’s card, made from the interests', async () => {
    mockDaily.interests = 'space';
    ai();
    await renderHome();
    await settled();

    expect(learn().getByText('Din ka card')).toBeOnTheScreen();
    expect(learn().getByRole('header', { name: CARD.title })).toBeOnTheScreen();
    expect(learn().getByText(CARD.topic)).toBeOnTheScreen();
    expect(learn().getByText(CARD.lines[1])).toBeOnTheScreen();
    expect(mockInterestsAsked).toBe(true);
    expect(sent('learning_card')).toEqual([{ today: TODAY, interests: 'space', recentTitles: [] }]);
  });

  it('gives another on "Aur ek", sending the titles already shown', async () => {
    mockDaily.rows.push({
      kind: 'learning_card',
      day: '2026-12-13',
      payload: { card: NEXT, recent: ['Cache kya hai'] },
    });
    ai({ learning_card: [CARD, NEXT] });
    const haptic = jest.spyOn(Haptics, 'performAndroidHapticsAsync').mockResolvedValue();
    await renderHome();
    await settled();
    expect(learn().getByText(CARD.title)).toBeOnTheScreen();

    await press('learn-more');
    expect(await learn().findByText(NEXT.title)).toBeOnTheScreen();
    expect(learn().queryByText(CARD.title)).toBeNull();
    expect(sent('learning_card')[1]).toMatchObject({ recentTitles: ['Compound interest', 'Cache kya hai'] });
    expect(haptic).toHaveBeenCalled();
  });

  it('keeps the card when "Aur ek" is past the daily limit, and says so', async () => {
    ai({ learning_card: [CARD, new AiQuotaError()] });
    await renderHome();
    await settled();

    await press('learn-more');
    expect(await learn().findByText(/AI limit khatam/)).toBeOnTheScreen();
    expect(learn().getByText(CARD.title)).toBeOnTheScreen();
  });

  it('fails on its own, without the robot, and can be tried again', async () => {
    ai({ learning_card: [new AiUnavailableError(), CARD] });
    await renderHome();
    await settled();
    expect(learn().getByText(/AI abhi available nahi/)).toBeOnTheScreen();
    expect(learn().queryByTestId(/^mascot-/)).toBeNull();

    await press('home-learn-retry');
    expect(await learn().findByText(CARD.title)).toBeOnTheScreen();
  });

  it('is the same card under More > Learn', async () => {
    mockDaily.rows.push({ kind: 'learning_card', day: TODAY, payload: { card: CARD, recent: [CARD.title] } });
    ai();
    await renderRouter({ 'more/learn': LearnScreen }, { initialUrl: '/more/learn', wrapper });
    expect(await learn().findByText(CARD.title)).toBeOnTheScreen();
    expect(sent('learning_card')).toEqual([]);
  });

  const openLearn = () => renderRouter({ 'more/learn': LearnScreen }, { initialUrl: '/more/learn', wrapper });
  const topicCard = () => within(screen.getByTestId('learn-topic-card'));

  it('makes a topic’s card once a day, apart from the day’s own', async () => {
    mockDaily.rows.push({ kind: 'learning_card', day: TODAY, payload: { card: CARD, recent: [CARD.title] } });
    ai({ learning_card: [NEXT] });
    await openLearn();
    await learn().findByText(CARD.title);
    expect(screen.queryByTestId('learn-topic-card')).toBeNull();

    await press('learn-topic-career');
    expect(await topicCard().findByText(NEXT.title)).toBeOnTheScreen();
    expect(sent('learning_card')).toEqual([{ today: TODAY, interests: 'career', recentTitles: [] }]);
    expect(mockDaily.rows.map((row) => row.kind).sort()).toEqual(['learning_card', 'learning_card:career']);

    await press('learn-topic-study');
    await waitFor(() => expect(sent('learning_card')).toHaveLength(2));
    await press('learn-topic-career');
    expect(await topicCard().findByText(NEXT.title)).toBeOnTheScreen();
    expect(sent('learning_card')).toHaveLength(2);
  });

  it('says why a topic’s card could not be made, and retries', async () => {
    mockDaily.rows.push({ kind: 'learning_card', day: TODAY, payload: { card: CARD, recent: [CARD.title] } });
    ai({ learning_card: [new AiQuotaError(), NEXT] });
    await openLearn();
    await press('learn-topic-habits');
    expect(await screen.findByTestId('learn-topic-card-error')).toBeOnTheScreen();
    await press('learn-topic-card-retry');
    expect(await topicCard().findByText(NEXT.title)).toBeOnTheScreen();
  });

  it('lists recent cards, and keeps the ones saved by hand', async () => {
    mockDaily.rows.push(
      { kind: 'learning_card', day: TODAY, payload: { card: CARD, recent: [CARD.title] } },
      { kind: 'learning_card:study', day: '2026-12-10', payload: { card: NEXT, recent: [NEXT.title] } },
    );
    ai();
    await openLearn();
    await waitFor(() => expect(screen.getAllByTestId('bite')).toHaveLength(2));

    await press('bites-saved');
    expect(screen.getByText('Koi saved card nahi.')).toBeOnTheScreen();
    await screen.findByTestId('learn-save');
    await press('learn-save');
    expect(within(screen.getByTestId('bite')).getByText(CARD.title)).toBeOnTheScreen();
    await press('bite-save');
    expect(screen.getByText('Koi saved card nahi.')).toBeOnTheScreen();
    expect(sent('learning_card')).toEqual([]);
  });

  it('picks a picture for the topic', () => {
    expect(topicIcon('technology')).toBe(CpuIcon);
    expect(topicIcon('Money')).toBe(CoinsIcon);
    expect(topicIcon('painting')).toBe(LightbulbIcon);
  });
});
