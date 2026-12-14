/** "Aaj ki khabar": cached for the day, credited, opens the source; loading, error and offline states. */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Linking } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { NewsCard } from '@/features/news/NewsCard';
import { validateNews } from '@/features/news/validators';
import { AiOfflineError, AiUnavailableError } from '@/lib/ai';

import { createFakeDailyDb } from '../test-utils/fake-daily-db';

jest.setTimeout(30_000);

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

async function show() {
  await render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <QueryClientProvider client={client}>
        <NewsCard />
      </QueryClientProvider>
    </SafeAreaProvider>,
  );
}

beforeEach(() => {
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
