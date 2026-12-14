/** "Aaj ki khabar": cached for the day, credited, opens the source; loading, error and offline states. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Linking } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { forgetBookmarks } from '@/features/news/bookmarks';
import { NewsCard } from '@/features/news/NewsCard';
import { NewsScreen } from '@/features/news/NewsScreen';
import { ago } from '@/features/news/StoryCard';
import { validateNews } from '@/features/news/validators';
import { AiOfflineError, AiUnavailableError } from '@/lib/ai';

import { createFakeDailyDb } from '../test-utils/fake-daily-db';

jest.setTimeout(30_000);

// The screen is drawn on its own, outside a navigator.
jest.mock('expo-router', () => ({ ...jest.requireActual('expo-router'), useIsFocused: () => true }));

const mockDaily = createFakeDailyDb();
jest.mock('@/lib/supabase', () => ({ supabase: { from: (name: 'daily_cache' | 'user_settings') => mockDaily.from(name) } }));
const mockCallAi = jest.fn();
jest.mock('@/lib/ai', () => ({ ...jest.requireActual('@/lib/ai'), callAi: (...args: unknown[]) => mockCallAi(...args) }));

const ITEMS = [1, 2, 3, 4, 5].map((n) => ({
  line: `Khabar number ${n}`,
  source: n % 2 ? 'The Hindu' : 'Mint',
  link: `https://news.example/${n}`,
  title: `Headline ${n}`,
}));

let client: QueryClient;

async function show(what = <NewsCard />) {
  await render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <QueryClientProvider client={client}>
        {what}
      </QueryClientProvider>
    </SafeAreaProvider>,
  );
}

beforeEach(async () => {
  await AsyncStorage.clear();
  forgetBookmarks();
  mockDaily.reset();
  mockCallAi.mockReset();
  jest.useFakeTimers({ now: new Date('2026-12-14T06:30:00Z') });
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } } });
});

afterEach(() => {
  client.clear();
  jest.useRealTimers();
});

it('validateNews keeps only good items with an http(s) link', () => {
  expect(validateNews({ items: [...ITEMS, { line: 'x', source: 'y', link: 'javascript:alert(1)' }] })?.items).toHaveLength(5);
  expect(validateNews({ items: [{ line: '', source: 'y', link: 'https://a.b' }] })).toBeNull();
  expect(validateNews({ text: 'hi' })).toBeNull();
});

it('makes the day\'s news once, shows five with their source, and opens one', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  mockCallAi.mockImplementation((_task, _input, validate) => Promise.resolve(validate({ items: ITEMS })));
  await show();
  await waitFor(() => expect(screen.getAllByTestId('news-item')).toHaveLength(5));
  expect(mockCallAi).toHaveBeenCalledTimes(1);
  expect(mockCallAi.mock.calls[0][0]).toBe('news_digest');
  expect(mockCallAi.mock.calls[0][1]).toEqual({ today: '2026-12-14', interests: ['technology', 'money', 'health', 'productivity'] });
  expect(screen.getAllByText('The Hindu')).toHaveLength(3);
  expect(mockDaily.rows[0]).toMatchObject({ kind: 'news_digest', day: '2026-12-14' });

  await fireEvent.press(screen.getAllByTestId('news-item')[1]);
  expect(open).toHaveBeenCalledWith('https://news.example/2');
});

it('uses the stored news of the day without an AI call', async () => {
  mockDaily.rows.push({ kind: 'news_digest', day: '2026-12-14', payload: { items: ITEMS } });
  await show();
  await waitFor(() => expect(screen.getAllByTestId('news-item')).toHaveLength(5));
  expect(mockCallAi).not.toHaveBeenCalled();
});

it('refresh makes new news', async () => {
  mockDaily.rows.push({ kind: 'news_digest', day: '2026-12-14', payload: { items: ITEMS } });
  mockCallAi.mockImplementation((_t, _i, validate) => Promise.resolve(validate({ items: [{ ...ITEMS[0], line: 'Bilkul nayi khabar' }] })));
  await show();
  await waitFor(() => screen.getByTestId('news-refresh'));
  await fireEvent.press(screen.getByTestId('news-refresh'));
  await waitFor(() => expect(screen.getByText('Bilkul nayi khabar')).toBeOnTheScreen());
});

it('shows a skeleton while loading, then the robot and a retry when it fails', async () => {
  let fail: (error: Error) => void = () => {};
  mockCallAi.mockImplementation(() => new Promise((_resolve, reject) => (fail = reject)));
  await show();
  expect(screen.getByTestId('home-news-loading')).toBeOnTheScreen();
  fail(new AiUnavailableError());
  await waitFor(() => expect(screen.getByTestId('home-news-error')).toBeOnTheScreen());
  expect(screen.getByTestId('mascot-thinking')).toBeOnTheScreen();
  mockCallAi.mockImplementation((_t, _i, validate) => Promise.resolve(validate({ items: ITEMS })));
  await fireEvent.press(screen.getByTestId('home-news-retry'));
  await waitFor(() => expect(screen.getAllByTestId('news-item')).toHaveLength(5));
});

it('says so when offline, with the sleepy robot', async () => {
  mockCallAi.mockRejectedValue(new AiOfflineError());
  await show();
  await waitFor(() => expect(screen.getByTestId('home-news-error')).toBeOnTheScreen());
  expect(screen.getByTestId('mascot-sleepy')).toBeOnTheScreen();
  expect(screen.getByText(/Internet nahi hai/)).toBeOnTheScreen();
});

const STORIES = [
  { title: 'Sansad mein bahas', source: 'The Hindu', link: 'https://news.example/in', category: 'india', image: 'https://img.example/in.jpg', published: '2026-12-14T04:30:00.000Z' },
  { title: 'Naya phone', source: 'Mint', link: 'https://news.example/tech', category: 'tech' },
  { title: 'World summit', source: 'BBC', link: 'https://news.example/world', category: 'world', image: 'http://img.example/plain.jpg' },
];
const stored = (payload: unknown) => mockDaily.rows.push({ kind: 'news_digest', day: '2026-12-14', payload });
const press = (testID: string) => fireEvent.press(screen.getByTestId(testID));

it('reads a digest kept from before categories, and drops only a bad extra', () => {
  expect(validateNews({ items: ITEMS })?.feed).toEqual([]);
  const read = validateNews({ items: [{ ...ITEMS[0], category: 'sport', image: 'http://a.b/c.jpg', published: 'kal' }], feed: [{ title: '' }] });
  expect(read).toEqual({ items: [ITEMS[0]], feed: [] });
  expect(validateNews({ items: ITEMS, feed: STORIES })?.feed.map((one) => one.image)).toEqual(['https://img.example/in.jpg', undefined, undefined]);
});

it.each([
  [undefined, ''],
  ['2026-12-14T06:30:00Z', 'abhi'],
  ['2026-12-14T06:00:00Z', '30 min pehle'],
  ['2026-12-14T05:30:00Z', '1 ghanta pehle'],
  ['2026-12-14T01:30:00Z', '5 ghante pehle'],
  ['2026-12-12T06:30:00Z', '2 din pehle'],
  ['2026-12-15T06:30:00Z', ''],
])('says how long ago %s was', (published, words) => {
  expect(ago(published, Date.parse('2026-12-14T06:30:00Z'))).toBe(words);
});

it('shows each category from the same day’s digest, with picture, category and time', async () => {
  stored({ items: ITEMS, feed: STORIES });
  await show(<NewsScreen />);
  await waitFor(() => expect(screen.getAllByTestId('news-item')).toHaveLength(5));

  await press('news-tab-india');
  expect(screen.getByText('Sansad mein bahas')).toBeOnTheScreen();
  expect(screen.queryByText('Naya phone')).toBeNull();
  expect(screen.getByText('2 ghante pehle')).toBeOnTheScreen();
  expect(screen.getByTestId('news-image').props.source).toEqual({ uri: 'https://img.example/in.jpg' });
  // A picture that will not load leaves the category's tile.
  await fireEvent(screen.getByTestId('news-image'), 'error');
  expect(screen.queryByTestId('news-image')).toBeNull();

  await press('news-tab-world');
  expect(screen.getByText('World summit')).toBeOnTheScreen();
  expect(screen.queryByTestId('news-image')).toBeNull();

  await press('news-tab-business');
  expect(screen.getByText(/abhi nahi hai/)).toBeOnTheScreen();
  expect(mockCallAi).not.toHaveBeenCalled();
});

it('bookmarks a story, keeps it on the phone and lists it under Saved', async () => {
  stored({ items: ITEMS, feed: STORIES });
  await show(<NewsScreen />);
  await press('news-tab-saved');
  expect(screen.getByText('Koi saved khabar nahi.')).toBeOnTheScreen();

  await press('news-tab-tech');
  await waitFor(() => screen.getByTestId('news-bookmark'));
  await press('news-bookmark');
  expect(screen.getByTestId('news-bookmark').props.accessibilityLabel).toBe('Bookmark hatao');
  expect(JSON.parse((await AsyncStorage.getItem('news-bookmarks')) ?? '[]')).toEqual([
    { headline: 'Naya phone', source: 'Mint', link: 'https://news.example/tech', category: 'tech' },
  ]);

  // After a fresh start the list is read back.
  await screen.unmount();
  forgetBookmarks();
  await show(<NewsScreen />);
  await press('news-tab-saved');
  await waitFor(() => expect(screen.getByText('Naya phone')).toBeOnTheScreen());
  await press('news-bookmark');
  expect(screen.getByText('Koi saved khabar nahi.')).toBeOnTheScreen();
});
