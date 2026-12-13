/**
 * Live questions: when the Assistant goes to the web, what it sends, what the answer may do and
 * how it looks. A fake AI; no network.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import type { PropsWithChildren } from 'react';
import { Linking, StyleSheet } from 'react-native';

import { parseAssistantReply } from '@/features/assistant/actions';
import { mayGoToWeb, parseWebAnswer, webInput } from '@/features/assistant/web';
import { AiOfflineError } from '@/lib/ai';
import { size } from '@/theme/theme';

import AssistantRoute from '../app/(tabs)/assistant';
import { createFakeAssistantDb } from '../test-utils/fake-assistant-db';

jest.setTimeout(30_000);

const mockDb = createFakeAssistantDb();
jest.mock('@/lib/supabase', () => ({
  supabase: { from: (name: string) => mockDb.from(name) },
}));

const mockCallAi = jest.fn();
jest.mock('@/lib/ai', () => ({
  ...jest.requireActual('@/lib/ai'),
  callAi: (...args: unknown[]) => mockCallAi(...args),
}));

jest.mock('@expo/ui/community/datetime-picker', () => ({ __esModule: true, default: () => null }));

const TODAY = '2026-12-13';
const QUESTION = 'India ka score kya hai?';
const OK = {
  status: 'ok',
  answer: 'India 250/4 hai, 40 over mein. Ticket ₹500 ka hai.',
  sources: [
    { name: 'cricbuzz.com', url: 'https://www.cricbuzz.com/a' },
    { name: 'ndtv.com', url: 'https://ndtv.com/b' },
  ],
};

/** The fake AI: what each task answers, run through the app's own validator. */
function ai(replies: { assistant?: unknown; web_search?: unknown }) {
  mockCallAi.mockImplementation(async (task: 'assistant' | 'web_search', _input, validate) => {
    const reply = replies[task];
    if (reply instanceof Error) throw reply;
    return validate(await reply);
  });
}
const LIVE = { reply: '', live: true, actions: [] };
const sent = (task: string) => mockCallAi.mock.calls.filter(([name]) => name === task).map(([, input]) => input);

describe('what counts as a live question', () => {
  it.each([QUESTION, 'aaj ki badi news', 'sone ka bhav kya hai', 'mere phone ka naya update aaya?'])(
    '%j may go to the web',
    (words) => expect(mayGoToWeb(words)).toBe(true),
  );

  it.each([
    'mera aaj ka kharcha kitna hai',
    'maine kitna paani piya',
    'mere tasks dikhao',
    'kitna kharch hua is mahine',
    'kitne kaam baaki hain',
  ])('%j never does: it is about the user', (words) => expect(mayGoToWeb(words)).toBe(false));

  it('sends the current message alone, at most 200 characters', () => {
    const input = webInput(`  ${'🏏'.repeat(300)}  `, TODAY);
    expect(Object.keys(input)).toEqual(['question', 'today']);
    expect([...input.question]).toHaveLength(200);
  });

  it('reads the live flag only when it is true, and then allows an empty reply', () => {
    expect(parseAssistantReply(LIVE, TODAY)).toEqual({ reply: '', actions: [], live: true });
    expect(parseAssistantReply({ reply: 'hi', live: 'yes', actions: [] }, TODAY)).not.toHaveProperty('live');
    expect(() => parseAssistantReply({ reply: '', actions: [] }, TODAY)).toThrow();
  });

  it('keeps only an answer and web links from the web reply', () => {
    const parsed = parseWebAnswer({
      ...OK,
      actions: [{ type: 'log_water', ml: 500 }],
      sources: [...OK.sources, { name: 'bad', url: 'javascript:alert(1)' }, { url: 'https://x.in' }],
    });
    expect(parsed).toEqual(OK);
    expect(() => parseWebAnswer({ status: 'ok', answer: 'x', sources: [] })).toThrow();
    expect(() => parseWebAnswer({ status: 'capped', answer: '  ', sources: [] })).toThrow();
    expect(() => parseWebAnswer({ status: 'maybe', answer: 'x', sources: [] })).toThrow();
    expect(parseWebAnswer({ status: 'failed' })).toEqual({ status: 'failed', answer: '', sources: [] });
  });
});

describe('on the screen', () => {
  let client: QueryClient;

  beforeEach(() => {
    mockDb.reset();
    mockCallAi.mockReset();
    jest.useFakeTimers({ now: new Date('2026-12-13T06:30:00Z') });
    client = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } },
    });
  });

  afterEach(() => {
    client.clear();
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  const open = () =>
    renderRouter(
      { assistant: AssistantRoute },
      {
        initialUrl: '/assistant',
        wrapper: ({ children }: PropsWithChildren) => (
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
      },
    );
  const say = async (words: string) => {
    await fireEvent.changeText(screen.getByTestId('chat-input'), words);
    await fireEvent.press(screen.getByTestId('chat-send'));
  };

  it('says it is looking on the web, then shows the answer with its sources', async () => {
    let answer: (value: unknown) => void = () => {};
    ai({ assistant: LIVE, web_search: new Promise((resolve) => (answer = resolve)) });
    await open();
    await say(QUESTION);

    expect(await screen.findByText('Web par dekh raha hoon...')).toBeOnTheScreen();
    expect(screen.getAllByTestId('orb-thinking').length).toBeGreaterThan(0);
    expect(sent('web_search')).toEqual([{ question: QUESTION, today: TODAY }]);

    await act(async () => answer(OK));

    const web = within(screen.getByTestId('web-card'));
    expect(web.getByText('Web se')).toBeOnTheScreen();
    expect(web.getByText(OK.answer)).toBeOnTheScreen();
    expect(screen.queryByText('Web par dekh raha hoon...')).toBeNull();
    expect(screen.queryByTestId('proposal')).toBeNull();

    const openUrl = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const chip = web.getByRole('link', { name: 'Source kholo: cricbuzz.com' });
    await fireEvent.press(chip);
    expect(openUrl).toHaveBeenCalledWith('https://www.cricbuzz.com/a');
    expect(StyleSheet.flatten(web.getByTestId('web-source-face-0').props.style).minHeight).toBe(size.touch);
  });

  it('does not search for an ordinary message', async () => {
    ai({ assistant: { reply: 'Theek hai.', actions: [] } });
    await open();
    await say('thanks');
    expect(await screen.findByText('Theek hai.')).toBeOnTheScreen();
    expect(sent('web_search')).toEqual([]);
  });

  it('does not search for a question about the user, whatever the model says', async () => {
    ai({ assistant: LIVE });
    await open();
    await say('mera aaj ka kharcha kitna hai');
    expect(await screen.findByText(/jawab abhi mere paas nahi/)).toBeOnTheScreen();
    expect(sent('web_search')).toEqual([]);
  });

  it('never shows the model web text again', async () => {
    ai({ assistant: LIVE, web_search: OK });
    await open();
    await say(QUESTION);
    await screen.findByTestId('web-card');

    ai({ assistant: { reply: 'Ji.', actions: [] } });
    await say('accha');
    await screen.findByText('Ji.');

    const next = JSON.stringify(sent('assistant')[1]);
    expect(next).toContain('(web se jawab diya)');
    expect(next).not.toContain('250/4');
  });

  it('keeps what the user asked to add, which the web had no part in', async () => {
    ai({ assistant: { ...LIVE, actions: [{ type: 'log_water', ml: 500 }] }, web_search: OK });
    await open();
    await say(`${QUESTION} aur 500 ml paani`);
    await screen.findByTestId('web-card');
    expect(screen.getAllByTestId('proposal')).toHaveLength(1);
  });

  it('says the cap is reached and that it did not search', async () => {
    ai({ assistant: LIVE, web_search: { status: 'capped', answer: 'Bina search pata nahi.', sources: [] } });
    await open();
    await say(QUESTION);

    const web = within(await screen.findByTestId('web-card'));
    expect(web.getByText('Bina web search')).toBeOnTheScreen();
    expect(web.getByText(/limit poori ho gayi/)).toBeOnTheScreen();
    expect(web.getByText('Bina search pata nahi.')).toBeOnTheScreen();
    expect(web.queryByText('Web se')).toBeNull();
  });

  it('says honestly that the search failed, and shows no fact', async () => {
    ai({ assistant: LIVE, web_search: { status: 'failed', answer: '', sources: [] } });
    await open();
    await say(QUESTION);

    const web = within(await screen.findByTestId('web-card'));
    expect(web.getByText('Web search fail hui')).toBeOnTheScreen();
    expect(web.getByText(/pakki jaankari nahi de sakta/)).toBeOnTheScreen();
    expect(web.queryByRole('link')).toBeNull();
  });

  it('a lost connection during the search keeps the question and says what happened', async () => {
    ai({ assistant: LIVE, web_search: new AiOfflineError() });
    await open();
    await say(QUESTION);

    const web = within(await screen.findByTestId('web-card'));
    expect(web.getByText(/Internet nahi hai/)).toBeOnTheScreen();
    expect(screen.getByText(QUESTION)).toBeOnTheScreen();
    await waitFor(() => expect(screen.queryByText('Web par dekh raha hoon...')).toBeNull());
  });
});
