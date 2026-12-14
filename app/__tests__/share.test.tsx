/** Share to Doraemon: text and links only, 4000 characters, a card every time, the text never stored. */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { plainShareCard, SHARE_MAX, sharedItem, shareRef } from '@/features/share/logic';
import { cardForShare, ShareSync } from '@/features/share/ShareSync';
import { AiOfflineError } from '@/lib/ai';

import { createFakeSuggestionsTable } from '../test-utils/fake-suggestions-table';

jest.setTimeout(30_000);

// Cleared after each test: a cache timer left running keeps the Jest worker alive.
let client: QueryClient | null = null;
afterEach(() => client?.clear());

const mockDb = createFakeSuggestionsTable();
jest.mock('@/lib/supabase', () => ({ supabase: { from: (name: string) => mockDb.from(name) } }));
const mockCallAi = jest.fn();
jest.mock('@/lib/ai', () => ({ ...jest.requireActual('@/lib/ai'), callAi: (...args: unknown[]) => mockCallAi(...args) }));

const mockIntent = { text: null as string | null, webUrl: null as string | null };
const mockReset = jest.fn();
jest.mock('expo-share-intent', () => ({
  ShareIntentModule: {},
  useShareIntent: () => ({
    hasShareIntent: Boolean(mockIntent.text || mockIntent.webUrl),
    shareIntent: { ...mockIntent, files: null, type: 'text' },
    resetShareIntent: mockReset,
  }),
}));

const NOW = new Date('2026-12-14T06:00:00Z');

beforeEach(() => {
  mockDb.reset();
  mockCallAi.mockReset();
  mockReset.mockReset();
  mockIntent.text = null;
  mockIntent.webUrl = null;
});

describe('sharedItem', () => {
  it('caps the text at 4000 characters', () => {
    const shared = sharedItem('a'.repeat(9000), null, NOW);
    expect(shared?.item.snippet).toHaveLength(SHARE_MAX);
    expect(shared?.item.resource).toEqual({ label: 'Share kiya hua text' });
  });

  it('a link alone is a card whose resource is the link, with nothing fetched', () => {
    const shared = sharedItem('https://www.example.com/fees?x=1', null, NOW);
    expect(shared?.linkOnly).toBe(true);
    expect(shared?.item.resource).toEqual({ label: 'example.com', url: 'https://www.example.com/fees?x=1' });
  });

  it('text with a link keeps both; a javascript link is not a link', () => {
    expect(sharedItem('Form bharo https://a.example/f', 'https://a.example/f', NOW)?.linkOnly).toBe(false);
    expect(sharedItem('javascript:alert(1)', 'javascript:alert(1)', NOW)?.item.resource.url).toBeUndefined();
  });

  it('nothing usable (an image only) is null', () => {
    expect(sharedItem(null, null, NOW)).toBeNull();
    expect(sharedItem('   ', null, NOW)).toBeNull();
  });

  it('the same text gets the same ref', () => {
    expect(shareRef('Kal party hai')).toBe(shareRef('Kal party hai'));
    expect(shareRef('Kal party hai')).not.toBe(shareRef('Kal party nahi hai'));
  });
});

describe('cardForShare', () => {
  it('asks the AI once and keeps its card, without the shared text', async () => {
    const shared = sharedItem('Fees 16 Dec tak bharni hai, warna 500 late fee', null, NOW);
    if (!shared) throw new Error('no item');
    mockCallAi.mockImplementation((_t, input, validate) =>
      Promise.resolve(validate({ cards: [{ ref: input.items[0].ref, title: 'Fees bharo', starts_on: '2026-12-16' }] })),
    );
    const card = await cardForShare(shared, '2026-12-14');
    expect(card).toMatchObject({ title: 'Fees bharo', source_kind: 'share', starts_on: '2026-12-16' });
    expect(JSON.stringify(mockDb.rows.suggestions)).not.toContain('late fee');

    // Shared again: the same card, no second AI call.
    await expect(cardForShare(shared, '2026-12-14')).resolves.toMatchObject({ title: 'Fees bharo' });
    expect(mockCallAi).toHaveBeenCalledTimes(1);
  });

  it('makes a plain card when the AI sees nothing to do', async () => {
    const shared = sharedItem('https://example.com/article', null, NOW);
    if (!shared) throw new Error('no item');
    mockCallAi.mockImplementation((_t, _i, validate) => Promise.resolve(validate({ cards: [] })));
    const card = await cardForShare(shared, '2026-12-14');
    expect(card).toMatchObject({ title: 'Share kiya hua link dekho', resource: { url: 'https://example.com/article' } });
    expect(plainShareCard(shared, 'x').steps).toEqual([]);
  });
});

describe('ShareSync', () => {
  async function show() {
    client = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } },
    });
    await render(
      <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
        <QueryClientProvider client={client}>
          <ShareSync />
        </QueryClientProvider>
      </SafeAreaProvider>,
    );
  }

  it('shows "Soch raha hoon..." and then the card', async () => {
    let answer: (value: unknown) => void = () => {};
    mockCallAi.mockImplementation((_t, input, validate) => new Promise((resolve) => {
      answer = () => resolve(validate({ cards: [{ ref: input.items[0].ref, title: 'Party ke liye gift lo', why: 'Kal 7 baje party' }] }));
    }));
    mockIntent.text = 'Kal 7 baje party hai, gift le aana';
    await show();
    await waitFor(() => expect(screen.getByText('Soch raha hoon...')).toBeOnTheScreen());
    expect(mockReset).toHaveBeenCalled();
    answer(null);
    await waitFor(() => expect(screen.getByTestId('suggestion-sheet')).toBeOnTheScreen());
    expect(screen.getByText('Party ke liye gift lo')).toBeOnTheScreen();
    // The shared text is shown from memory.
    expect(screen.getByText('Kal 7 baje party hai, gift le aana')).toBeOnTheScreen();
  });

  it('offline: says so with the robot and a retry, never a crash', async () => {
    mockCallAi.mockRejectedValue(new AiOfflineError());
    mockIntent.text = 'Kuch bhi';
    await show();
    await waitFor(() => expect(screen.getByTestId('share-failed')).toBeOnTheScreen());
    expect(screen.getByTestId('mascot-sleepy')).toBeOnTheScreen();
    expect(screen.getByTestId('share-retry')).toBeOnTheScreen();
  });

  it('draws nothing when nothing was shared', async () => {
    await show();
    expect(screen.queryByTestId('share-wait')).toBeNull();
  });
});
