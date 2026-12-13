/**
 * The two things the Assistant does itself, without the AI: a "note this" message becomes a note
 * proposal, and a typed "new chat" runs the real Nayi chat.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import type { PropsWithChildren } from 'react';
import { Alert, type AlertButton } from 'react-native';

import { validateActions } from '@/features/assistant/actions';
import { newChatCommand, noteCommand } from '@/features/assistant/commands';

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

describe('noteCommand', () => {
  it.each([
    ['Note: doodh lana hai', 'doodh lana hai'],
    ['note : doodh lana hai', 'doodh lana hai'],
    ['NOTE- doodh lana hai', 'doodh lana hai'],
    ['note karo doodh lana hai', 'doodh lana hai'],
    ['Note karo ki kal bank jana hai', 'kal bank jana hai'],
    ['note kar lo: chabi Ravi ke paas hai', 'chabi Ravi ke paas hai'],
    ['note kar lena, gas book karni hai', 'gas book karni hai'],
    ['note karlo wifi password badalna hai', 'wifi password badalna hai'],
    ['note karna doodh lana hai', 'doodh lana hai'],
    ['note kijiye meeting ka link mail mein hai', 'meeting ka link mail mein hai'],
    ['ek note: mummy ko call karna', 'mummy ko call karna'],
    ['please note karo doodh', 'doodh'],
    ['yaad rakhna doodh lana hai', 'doodh lana hai'],
    ['Yaad rakhna ki Sunday ko dhobi aayega', 'Sunday ko dhobi aayega'],
    ['yad rakhna: parking B2 mein hai', 'parking B2 mein hai'],
    ['yaad rakho gaadi ki service March mein hai', 'gaadi ki service March mein hai'],
    ['yaad rakh lena 200 Ravi se lene hain', '200 Ravi se lene hain'],
    ['  note karo\ndoodh\nbread  ', 'doodh\nbread'],
  ])('reads %j as a note', (message, body) => {
    expect(noteCommand(message)).toEqual({ body });
  });

  it('keeps an empty command as a note with nothing in it yet', () => {
    expect(noteCommand('note karo')).toEqual({ body: '' });
    expect(noteCommand('yaad rakhna:')).toEqual({ body: '' });
  });

  it.each([
    'doodh lana hai',
    'kal yaad dilana doodh lana hai', // a reminder is a task
    'note karne wala app kaunsa hai',
    'yaad rakhne ka tarika batao',
    'notebook kharidni hai',
    'mere notes dikhao',
    'note karna kaise band karun?',
    '200 ka chai',
  ])('leaves %j to the AI', (message) => {
    expect(noteCommand(message)).toBeNull();
  });
});

describe('newChatCommand', () => {
  it.each([
    'New chat',
    'new chat.',
    'naya chat',
    'Nayi chat!',
    'nai chat',
    'newchat',
    'new chat karo',
    'naya chat shuru karo',
    'nayi chat kholo',
    'start new chat',
    'please new chat',
    'new chat kar do',
  ])('%j asks for a new chat', (message) => {
    expect(newChatCommand(message)).toBe(true);
  });

  it.each(['new chat ka matlab kya hai', 'naya chat app batao', 'chat', 'new task', 'aaj naya kya hai'])(
    '%j does not',
    (message) => {
      expect(newChatCommand(message)).toBe(false);
    },
  );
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

  it('proposes a note, not a task, without asking the AI', async () => {
    await open();
    await say('yaad rakhna doodh lana hai');

    expect(mockCallAi).not.toHaveBeenCalled();
    const card = within(screen.getByTestId('proposal'));
    expect(card.getByText('doodh lana hai')).toBeOnTheScreen();
    expect(card.getByText('Note')).toBeOnTheScreen();
    expect(mockDb.rows.notes).toHaveLength(0);

    await fireEvent.press(card.getByTestId('proposal-confirm'));
    await waitFor(() => expect(mockDb.rows.notes).toHaveLength(1));
    expect(mockDb.rows.notes[0]).toMatchObject({ title: 'doodh lana hai', body: '' });
    expect(mockDb.rows.tasks).toHaveLength(0);
  });

  it('asks what to note when the command is empty', async () => {
    await open();
    await say('note karo');

    expect(mockCallAi).not.toHaveBeenCalled();
    expect(screen.getByText(/Kya note karna hai/)).toBeOnTheScreen();
    expect(screen.queryByTestId('proposal')).toBeNull();
  });

  it('really starts a new chat, and never claims one it did not', async () => {
    mockCallAi.mockResolvedValue({ reply: 'Namaste!', actions: [], live: false });
    await open();
    await say('hello');
    expect(await screen.findByText('Namaste!')).toBeOnTheScreen();

    await say('naya chat');

    expect(mockCallAi).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Namaste!')).toBeNull();
    expect(screen.queryByText('naya chat')).toBeNull();
    expect(screen.getByText('Kya karna hai aaj?')).toBeOnTheScreen();
    expect(screen.getByTestId('chat-input').props.value).toBe('');
  });

  it('asks before dropping an open proposal', async () => {
    let buttons: AlertButton[] = [];
    jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, given) => {
      buttons = given ?? [];
    });
    await open();
    await say('note: chabi');
    await say('new chat');

    expect(Alert.alert).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('proposal')).toBeOnTheScreen();

    await act(async () => buttons.find((button) => button.text === 'Nayi chat')?.onPress?.());
    expect(screen.queryByTestId('proposal')).toBeNull();
  });
});

describe('the title of a note the model proposes', () => {
  it('replaces a generic title with the first useful line', () => {
    const [made] = validateActions(
      [{ type: 'create_note', title: 'Proposal Note', body: 'Wifi password badalna hai\nrouter ke peeche' }],
      '2026-12-14',
    );
    expect(made).toEqual({ type: 'create_note', title: 'Wifi password badalna hai', body: 'router ke peeche' });
  });

  it('keeps a title that says something', () => {
    const [made] = validateActions([{ type: 'create_note', title: 'Grocery', body: 'milk' }], '2026-12-14');
    expect(made).toEqual({ type: 'create_note', title: 'Grocery', body: 'milk' });
  });
});
