/** The Notes screen and quick capture as Prince uses them, against an in-memory table. */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import type { PropsWithChildren, ReactElement } from 'react';
import { Alert, type AlertButton } from 'react-native';

import { __auth } from '../__mocks__/expo-local-authentication';
import HomeTab from '../app/(tabs)/index';
import NotesRoute from '../app/more/notes';
import { createFakeNotesTable } from '../test-utils/fake-notes-table';
import { DENIED_ERROR, NETWORK_ERROR } from '../test-utils/errors';
import { glows } from '../test-utils/glows';

const mockTable = createFakeNotesTable();
jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: (name: string) => mockTable.from(name),
    rpc: (name: string, args: Record<string, string>) => mockTable.rpc(name, args),
  },
}));

// The finger's part of a swipe is the library's; here opening is called as it would call it.
const mockClosed: string[] = [];
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => {
  const { useImperativeHandle } = require('react');
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: ({ ref, testID, onSwipeableOpen, children }: Record<string, never>) => {
      useImperativeHandle(ref, () => ({ close: () => mockClosed.push(testID) }), [testID]);
      return (
        <View testID={testID} {...{ onSwipeableOpen }}>
          {children}
        </View>
      );
    },
  };
});

// The first test compiles the screen, which takes longer than 5 s on a cold Jest cache.
jest.setTimeout(30_000);

// 00:30 IST on 1 December: still 30 November in UTC.
const NOW = new Date('2026-11-30T19:00:00Z');

let client: QueryClient;
let alertButtons: AlertButton[];
let alertTitle: string | null | undefined;

const press = async (testID: string) => {
  await fireEvent.press(screen.getByTestId(testID));
};
const type = async (testID: string, text: string) => {
  await fireEvent.changeText(screen.getByTestId(testID), text);
};
/** Two taps in the same frame, before the screen can redraw. */
const doubleTap = async (testID: string) => {
  const button = screen.getByTestId(testID);
  await act(async () => {
    void fireEvent.press(button);
    void fireEvent.press(button);
  });
};
/** The Android back button, which a Modal receives as `onRequestClose`. */
const androidBack = async (testID: string) => {
  await fireEvent(screen.getByTestId(testID), 'requestClose');
};
const answerAlert = async (label: string) => {
  await act(async () => alertButtons.find((button) => button.text === label)!.onPress?.());
};
const value = (testID: string) => screen.getByTestId(testID).props.value;
const listed = () =>
  screen.queryAllByTestId(/^note-row-/).map((row) => row.props.testID.slice('note-row-'.length));
const swipe = async (id: string) => {
  await fireEvent(screen.getByTestId(`swipe-${id}`), 'swipeableOpen');
};
const hold = async (id: string) => {
  await fireEvent(screen.getByTestId(`note-row-${id}`), 'longPress');
};
/** A choice from a screen reader's actions menu. */
const action = async (id: string, actionName: string) => {
  await fireEvent(screen.getByTestId(`note-row-${id}`), 'accessibilityAction', {
    nativeEvent: { actionName },
  });
};
const menu = async (choice: string) => {
  await press('notes-menu');
  await press(choice);
};
/** Which folder chip is chosen in the editor. */
const chosenFolder = () =>
  screen
    .getAllByTestId(/^pick-folder-(?!row|new)/)
    .find((chip) => chip.props.accessibilityState.selected)
    ?.props.testID.slice('pick-folder-'.length);
/** Makes a folder from inside the editor. */
const newFolder = async (name: string) => {
  await press('pick-folder-new');
  await type('folder-name', name);
  await press('folder-save');
  await waitFor(() => expect(screen.queryByTestId('folder-sheet')).toBeNull());
};
const editor = () => screen.queryByTestId('note-editor');
const sheet = () => screen.queryByTestId('capture-sheet');

async function render(Component: () => ReactElement) {
  await renderRouter(
    { index: Component },
    {
      wrapper: ({ children }: PropsWithChildren) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    },
  );
}

async function renderNotes() {
  await render(NotesRoute);
  await waitFor(() => expect(screen.getByTestId('notes-search')).toBeOnTheScreen());
  await waitFor(() => expect(screen.queryByTestId('notes-loading')).toBeNull());
}

beforeEach(() => {
  mockTable.reset();
  mockClosed.length = 0;
  __auth.reset();
  jest.useFakeTimers({ now: NOW });
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
  alertButtons = [];
  alertTitle = undefined;
  jest.spyOn(Alert, 'alert').mockImplementation((title, _message, buttons) => {
    alertTitle = title;
    alertButtons = buttons ?? [];
  });
});

afterEach(() => {
  client.clear();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('list', () => {
  it('starts empty', async () => {
    await renderNotes();
    expect(screen.getByText('Abhi koi note nahi hai.')).toBeOnTheScreen();
    expect(screen.getByTestId('mascot-happy')).toBeOnTheScreen();

    await press('empty-write');
    expect(screen.getByText('Pehla note likho')).toBeOnTheScreen();
    expect(sheet()).toBeOnTheScreen();
    await press('capture-cancel');
    expect(sheet()).toBeNull();
  });

  it('shows the newest first, with IST dates', async () => {
    mockTable.add({ id: 'a', title: 'older', updated_at: '2026-11-30T18:00:00+00:00' });
    mockTable.add({ id: 'b', title: 'newer', updated_at: '2026-11-30T18:45:00.123456+00:00' });
    await renderNotes();

    expect(listed()).toEqual(['b', 'a']);
    expect(screen.getByText('Today, 12:15 AM')).toBeOnTheScreen();
    expect(screen.getByText('30 Nov, 11:30 PM')).toBeOnTheScreen();
  });

  it('gives a note without a title a readable row, and shortens a very long one', async () => {
    mockTable.add({ id: 'a', body: 'only a body' });
    mockTable.add({ id: 'b', title: 'long', body: 'y'.repeat(100_000) });
    await renderNotes();

    expect(within(screen.getByTestId('note-row-a')).getByText('(No title)')).toBeOnTheScreen();
    const preview = within(screen.getByTestId('note-row-b')).getByText(/^y+$/);
    expect(preview.props.children.length).toBeLessThanOrEqual(200);
  });

  it('searches titles and bodies, and filters by folder', async () => {
    mockTable.add({ id: 'gym', title: 'Gym plan', body: 'legs', folder: 'Health' });
    mockTable.add({ id: 'diet', title: 'Diet', folder: 'Health' });
    mockTable.add({ id: 'trip', title: 'Trip', body: 'second leg' });
    await renderNotes();

    await type('notes-search', 'LEG');
    expect(listed().sort()).toEqual(['gym', 'trip']);

    await press('filter-folder-Health');
    expect(listed()).toEqual(['gym']);

    await type('notes-search', 'yoga');
    expect(screen.getByText('Koi note match nahi hua.')).toBeOnTheScreen();

    await press('clear-search');
    expect(value('notes-search')).toBe('');
    await press('filter-all');
    expect(listed()).toHaveLength(3);
  });

  it('deletes on a swipe, only softly, and leaves an emptied folder', async () => {
    mockTable.add({ id: 'a', title: 'keep' });
    mockTable.add({ id: 'b', title: 'bye', folder: 'Temp' });
    await renderNotes();
    await press('filter-folder-Temp');

    await swipe('b');

    await waitFor(() => expect(listed()).toEqual(['a']));
    expect(alertTitle).toBeUndefined();
    expect(screen.queryByTestId('filter-folder-Temp')).toBeNull();
    expect(mockTable.rows).toHaveLength(2);
    expect(mockTable.rows[1].deleted_at).not.toBeNull();
    expect(screen.getByText('Note delete hua')).toBeOnTheScreen();
  });

  it('brings the note back with "Undo", which stays for 5 seconds', async () => {
    mockTable.add({ id: 'a', title: 'oops' });
    await renderNotes();
    await swipe('a');
    await waitFor(() => expect(listed()).toEqual([]));

    await act(async () => void jest.advanceTimersByTime(4_000));
    await press('undo-delete');

    await waitFor(() => expect(listed()).toEqual(['a']));
    await waitFor(() => expect(mockTable.rows[0].deleted_at).toBeNull());
    expect(screen.queryByText('Note delete hua')).toBeNull();

    await swipe('a');
    await waitFor(() => expect(screen.getByTestId('undo-delete')).toBeOnTheScreen());
    await act(async () => void jest.advanceTimersByTime(5_000));
    expect(screen.queryByTestId('undo-delete')).toBeNull();
    expect(mockTable.rows[0].deleted_at).not.toBeNull();
  });

  it.each(['the menu', 'a screen reader'])('deletes from %s too', async (how) => {
    mockTable.add({ id: 'a', title: 'bye' });
    await renderNotes();

    if (how === 'the menu') {
      await hold('a');
      await press('menu-delete');
    } else {
      await action('a', 'delete');
    }

    await waitFor(() => expect(listed()).toEqual([]));
    expect(mockTable.rows[0].deleted_at).not.toBeNull();
    expect(screen.getByTestId('undo-delete')).toBeOnTheScreen();
  });

  it('keeps the note and says so when deleting fails', async () => {
    mockTable.add({ id: 'a', title: 'stays' });
    await renderNotes();
    mockTable.error = NETWORK_ERROR;

    await swipe('a');

    await waitFor(() =>
      expect(screen.getByText('Delete nahi hua. Internet check karo.')).toBeOnTheScreen(),
    );
    expect(listed()).toEqual(['a']);
    expect(screen.queryByTestId('undo-delete')).toBeNull();
    // Not left swiped open.
    expect(mockClosed).toEqual(['swipe-a']);
  });

  it('says so when "Undo" fails', async () => {
    mockTable.add({ id: 'a', title: 'gone' });
    await renderNotes();
    await swipe('a');
    await waitFor(() => expect(mockTable.rows[0].deleted_at).not.toBeNull());

    mockTable.error = NETWORK_ERROR;
    await press('undo-delete');

    await waitFor(() =>
      expect(screen.getByText('Wapas nahi aaya. Recently Deleted se wapas lao.')).toBeOnTheScreen(),
    );
    expect(listed()).toEqual([]);
  });

  it('offers a retry when the list cannot load', async () => {
    mockTable.add({ id: 'a', title: 'saved before' });
    mockTable.error = { message: 'offline' };
    await renderNotes();

    expect(screen.getByText('Notes load nahi hue.')).toBeOnTheScreen();
    mockTable.error = null;
    await press('notes-retry');
    await waitFor(() => expect(listed()).toEqual(['a']));
  });
});

describe('editor', () => {
  /** Opens a saved note: notes are added with the "+" button and filled out here. */
  const openNote = async (note: Parameters<typeof mockTable.add>[0] = { id: 'a', title: 'first' }) => {
    mockTable.add({ updated_at: '2026-01-01T00:00:00Z', ...note });
    await renderNotes();
    await press(`note-row-${note.id}`);
  };

  it('has one way to add a note: the "+" button', async () => {
    await renderNotes();
    expect(screen.queryByTestId('new-note')).toBeNull();
    expect(screen.queryByText('New note')).toBeNull();
    expect(screen.getByLabelText('Quick capture')).toBeOnTheScreen();
  });

  it('moves a note into a new folder', async () => {
    await openNote();
    await type('note-title', '  Reading list ');
    await newFolder('  Books ');
    expect(chosenFolder()).toBe('Books');
    await type('note-body', 'Deep Work');
    await press('save-note');

    await waitFor(() => expect(editor()).toBeNull());
    expect(mockTable.rows).toMatchObject([
      { title: 'Reading list', body: 'Deep Work', folder: 'Books' },
    ]);
    expect(screen.getByText('Reading list')).toBeOnTheScreen();
    expect(screen.getByTestId('filter-folder-Books')).toBeOnTheScreen();
  });

  it('lets another folder be picked', async () => {
    await openNote({ id: 'a', title: 'a', folder: 'Work' });
    expect(chosenFolder()).toBe('Work');
    await press('pick-folder-Inbox');
    expect(chosenFolder()).toBe('Inbox');
  });

  it('makes no folder from typing, and refuses a name already taken', async () => {
    mockTable.add({ id: 'w', title: 'w', folder: 'Work' });
    await openNote();
    expect(screen.queryByTestId('note-folder')).toBeNull();

    await press('pick-folder-new');
    await type('folder-name', ' work ');
    expect(screen.getByText('Is naam ka folder pehle se hai.')).toBeOnTheScreen();
    expect(screen.getByTestId('folder-save')).toBeDisabled();
    await press('folder-cancel');
    await answerAlert('Discard');

    expect(editor()).toBeOnTheScreen();
    expect(chosenFolder()).toBe('Inbox');
    expect(mockTable.folders).toEqual([]);
    expect(mockTable.writes()).toEqual([]);
  });

  it('does not save a note that has been emptied', async () => {
    await openNote();
    await type('note-title', '   ');
    await type('note-body', ' \n\n ');
    expect(screen.getByText('Note mein title ya kuch text chahiye.')).toBeOnTheScreen();
    expect(screen.getByTestId('save-note')).toBeDisabled();
    await press('save-note');

    expect(mockTable.writes()).toEqual([]);
  });

  it('saves once on a double tap', async () => {
    await openNote();
    await type('note-title', 'once');
    await doubleTap('save-note');

    await waitFor(() => expect(editor()).toBeNull());
    expect(mockTable.writes()).toHaveLength(1);
    expect(mockTable.rows).toHaveLength(1);
  });

  it('keeps what was typed when saving fails, and saves it on the next try', async () => {
    await openNote();
    await type('note-title', 'T');
    await newFolder('Work');
    await type('note-body', 'long thought');
    mockTable.error = { message: 'offline' };
    await press('save-note');

    await waitFor(() => expect(screen.getByTestId('note-error')).toBeOnTheScreen());
    expect([value('note-title'), chosenFolder(), value('note-body')]).toEqual([
      'T',
      'Work',
      'long thought',
    ]);

    mockTable.error = null;
    await press('save-note');
    await waitFor(() => expect(editor()).toBeNull());
    expect(mockTable.rows).toMatchObject([{ title: 'T', body: 'long thought', folder: 'Work' }]);
  });

  it('does not blame the internet when the server refuses a note', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    await openNote();
    await type('note-body', 'long thought');
    mockTable.error = DENIED_ERROR;
    await press('save-note');

    await waitFor(() => expect(screen.getByTestId('note-error')).toHaveTextContent(/code 42501/));
    expect(screen.queryByText(/[Ii]nternet/)).toBeNull();
    expect(value('note-body')).toBe('long thought');
  });

  it('keeps over-long text on screen and explains why it cannot be saved', async () => {
    await openNote();
    await type('note-body', 'x'.repeat(100_001));

    expect(screen.getByText('Bahut lamba hai: 1,00,001 / 1,00,000 characters.')).toBeOnTheScreen();
    expect(screen.getByTestId('save-note')).toBeDisabled();
    expect(value('note-body')).toHaveLength(100_001);

    await type('note-body', 'x'.repeat(100_000));
    await press('save-note');
    await waitFor(() => expect(editor()).toBeNull());
    expect(mockTable.rows[0].body).toHaveLength(100_000);
  });

  it('edits an existing note in place', async () => {
    mockTable.add({ id: 'a', title: 'old', updated_at: '2026-01-01T00:00:00Z' });
    mockTable.add({ id: 'b', title: 'other', updated_at: '2026-02-01T00:00:00Z' });
    await renderNotes();

    await press('note-row-a');
    expect(value('note-title')).toBe('old');
    await type('note-body', 'added');
    await press('save-note');

    await waitFor(() => expect(editor()).toBeNull());
    expect(mockTable.rows).toHaveLength(2);
    expect(mockTable.rows[0]).toMatchObject({ id: 'a', title: 'old', body: 'added' });
    expect(listed()).toEqual(['a', 'b']);
  });

  it('writes nothing when an unchanged note is saved or closed', async () => {
    mockTable.add({ id: 'a', title: 'same', updated_at: '2026-01-01T00:00:00Z' });
    await renderNotes();

    await press('note-row-a');
    await press('save-note');
    expect(editor()).toBeNull();

    await press('note-row-a');
    await androidBack('note-editor');
    expect(editor()).toBeNull();
    expect(alertTitle).toBeUndefined();
    expect(mockTable.writes()).toEqual([]);
  });

  it.each(['the back button', 'Cancel'])('asks before throwing away typing on %s', async (how) => {
    await openNote();
    await type('note-body', 'do not lose me');
    const close = () => (how === 'Cancel' ? press('cancel-note') : androidBack('note-editor'));

    await close();
    expect(alertTitle).toBe('Discard changes?');
    await answerAlert('Keep editing');
    expect(value('note-body')).toBe('do not lose me');

    await close();
    await answerAlert('Discard');
    expect(editor()).toBeNull();
    expect(mockTable.writes()).toEqual([]);
  });
});

describe('quick capture', () => {
  const open = async () => {
    await press('quick-capture');
    expect(sheet()).toBeOnTheScreen();
  };

  it('saves the first line as the title, in Inbox', async () => {
    await renderNotes();
    await open();
    await type('capture-text', 'Idea: app\nmore text');
    await press('capture-save');

    await waitFor(() => expect(sheet()).toBeNull());
    expect(mockTable.rows).toMatchObject([
      { title: 'Idea: app', body: 'more text', folder: 'Inbox' },
    ]);
    await waitFor(() => expect(screen.getByText('Idea: app')).toBeOnTheScreen());
  });

  it('saves into the folder being viewed, and says so', async () => {
    mockTable.add({ title: 'a', folder: 'Work' });
    await renderNotes();
    await press('filter-folder-Work');
    await open();
    await type('capture-text', 'standup');
    await press('capture-save');

    await waitFor(() => expect(sheet()).toBeNull());
    expect(mockTable.rows[1]).toMatchObject({ title: 'standup', folder: 'Work' });
    expect(screen.getByText('Saved to Work')).toBeOnTheScreen();
    await waitFor(() => expect(screen.getByText('standup')).toBeOnTheScreen());
  });

  it('does not duplicate when the reply was lost and the text was then changed', async () => {
    await renderNotes();
    await open();
    await type('capture-text', 'first');
    mockTable.loseNextReply = true;
    await press('capture-save');
    await waitFor(() => expect(screen.getByTestId('capture-error')).toBeOnTheScreen());

    await type('capture-text', 'first and more');
    await press('capture-save');

    await waitFor(() => expect(sheet()).toBeNull());
    expect(mockTable.rows).toMatchObject([{ title: 'first and more' }]);
  });

  it('does not save blank text', async () => {
    await renderNotes();
    await open();
    await type('capture-text', '  \n ');
    expect(screen.getByTestId('capture-save')).toBeDisabled();
    await press('capture-save');
    expect(mockTable.writes()).toEqual([]);
  });

  it('saves once on a double tap', async () => {
    await renderNotes();
    await open();
    await type('capture-text', 'once');
    await doubleTap('capture-save');

    await waitFor(() => expect(sheet()).toBeNull());
    expect(mockTable.writes()).toHaveLength(1);
    expect(mockTable.rows).toHaveLength(1);
  });

  it('does not blame the internet when the server refuses a quick capture', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    await renderNotes();
    await open();
    await type('capture-text', 'remember this');
    mockTable.error = DENIED_ERROR;
    await press('capture-save');

    await waitFor(() => expect(screen.getByTestId('capture-error')).toHaveTextContent(/code 42501/));
    expect(screen.queryByText(/[Ii]nternet/)).toBeNull();
    expect(value('capture-text')).toBe('remember this');
  });

  it('keeps the text when saving fails, and a retry does not duplicate', async () => {
    await renderNotes();
    await open();
    await type('capture-text', 'remember this');
    mockTable.loseNextReply = true;
    await press('capture-save');

    await waitFor(() => expect(screen.getByTestId('capture-error')).toBeOnTheScreen());
    expect(value('capture-text')).toBe('remember this');

    await press('capture-save');
    await waitFor(() => expect(sheet()).toBeNull());
    expect(mockTable.rows).toHaveLength(1);
  });

  it('refuses over-long text without dropping any of it', async () => {
    await renderNotes();
    await open();
    await type('capture-text', 'x'.repeat(100_001));

    expect(screen.getByText('Bahut lamba hai: 1,00,001 / 1,00,000 characters.')).toBeOnTheScreen();
    expect(screen.getByTestId('capture-save')).toBeDisabled();
    expect(value('capture-text')).toHaveLength(100_001);
  });

  it('asks before throwing away typing', async () => {
    await renderNotes();
    await open();
    await type('capture-text', 'half a thought');
    await androidBack('capture-sheet');

    expect(alertTitle).toBe('Discard changes?');
    expect(sheet()).toBeOnTheScreen();
    await answerAlert('Discard');
    expect(sheet()).toBeNull();

    // The next capture starts empty.
    await open();
    expect(value('capture-text')).toBe('');
    await press('capture-cancel');
    expect(sheet()).toBeNull();
  });

  it('works from Home and says where the note went', async () => {
    await render(HomeTab);
    await waitFor(() => expect(screen.getByTestId('quick-capture')).toBeOnTheScreen());
    await open();
    await type('capture-text', 'Buy milk');
    await press('capture-save');

    await waitFor(() => expect(sheet()).toBeNull());
    expect(screen.getByText('Saved to Sab notes')).toBeOnTheScreen();
    expect(mockTable.rows).toMatchObject([{ title: 'Buy milk', folder: 'Inbox' }]);
    // The message goes away by itself.
    await act(async () => void jest.advanceTimersByTime(3_000));
    expect(screen.queryByText('Saved to Sab notes')).toBeNull();
  });
});

it.each([
  ['Home', HomeTab],
  ['Notes', NotesRoute],
])('%s glows only on its "+" button', async (_name, Route) => {
  await render(Route);
  expect(glows()).toHaveLength(1);
});

describe('locked notes', () => {
  const secret = { id: 'a', title: 'Bank', body: 'PIN 4321', locked: true };

  it('shows only the title, and search does not read its text', async () => {
    mockTable.add(secret);
    mockTable.add({ id: 'b', body: 'only words', locked: true });
    await renderNotes();

    expect(screen.queryByText(/4321|only words/)).toBeNull();
    expect(screen.getByText('Locked note')).toBeOnTheScreen();
    await type('notes-search', '4321');
    expect(listed()).toEqual([]);
    await type('notes-search', 'bank');
    expect(listed()).toEqual(['a']);
  });

  it('opens only after the phone says yes', async () => {
    mockTable.add(secret);
    await renderNotes();

    __auth.result = { success: false, error: 'user_cancel' };
    await press('note-row-a');
    expect(editor()).toBeNull();
    expect(screen.getByText('Note band hi raha.')).toBeOnTheScreen();

    __auth.result = { success: true };
    await press('note-row-a');
    await waitFor(() => expect(value('note-body')).toBe('PIN 4321'));
  });

  it('stays closed on a phone without a screen lock', async () => {
    mockTable.add(secret);
    await renderNotes();
    __auth.level = 0;
    await press('note-row-a');
    expect(editor()).toBeNull();
    expect(screen.getByText(/screen lock/)).toBeOnTheScreen();
  });

  it('is locked from the editor, and saved as locked', async () => {
    mockTable.add({ id: 'a', title: 'plain', body: 'words' });
    await renderNotes();
    await press('note-row-a');
    await press('note-lock');
    await press('save-note');

    await waitFor(() => expect(editor()).toBeNull());
    expect(mockTable.rows[0]).toMatchObject({ locked: true, body: 'words' });
    expect(__auth.prompts).toEqual(['Note lock karo']);
  });

  it('shows nothing of it on Home, which lists no notes', async () => {
    mockTable.add(secret);
    await render(HomeTab);
    await waitFor(() => expect(screen.getByTestId('quick-note')).toBeOnTheScreen());
    expect(screen.queryByText('Bank')).toBeNull();
    expect(screen.queryByText(/4321/)).toBeNull();
  });
});

describe('cards and their menu', () => {
  it('shows the preview, folder tag, date and bell', async () => {
    mockTable.add({
      id: 'a',
      title: 'Call',
      body: 'about rent',
      folder: 'Home',
      updated_at: '2026-11-30T18:45:00Z',
      remind_at: '2026-12-02T03:30:00Z',
    });
    await renderNotes();

    const card = within(screen.getByTestId('note-row-a'));
    expect(card.getByText('about rent')).toBeOnTheScreen();
    expect(card.getByTestId('note-folder-tag-a')).toHaveTextContent('Home');
    expect(card.getByText('Today, 12:15 AM')).toBeOnTheScreen();
    expect(card.getByTestId('note-bell-a')).toBeOnTheScreen();
    expect(screen.getByTestId('note-row-a').props.accessibilityLabel).toMatch(/Home.*Reminder/);
  });

  it('shows only the title and a lock on a locked note', async () => {
    mockTable.add({
      id: 'a',
      title: 'Bank',
      body: 'PIN 4321',
      folder: 'Money',
      locked: true,
      remind_at: '2026-12-02T03:30:00Z',
    });
    await renderNotes();

    const card = within(screen.getByTestId('note-row-a'));
    expect(card.getByText('Bank')).toBeOnTheScreen();
    expect(card.getByTestId('note-lock-icon')).toBeOnTheScreen();
    expect(card.queryByText(/4321|Money|AM|PM/)).toBeNull();
    expect(card.queryByTestId('note-bell-a')).toBeNull();
    expect(screen.getByTestId('note-row-a').props.accessibilityLabel).toBe('Locked note, Bank');
  });

  it('offers the three actions to a screen reader', async () => {
    mockTable.add({ id: 'a', title: 'x' });
    await renderNotes();
    expect(screen.getByTestId('note-row-a').props.accessibilityActions).toEqual([
      { name: 'delete', label: 'Delete' },
      { name: 'lock', label: 'Lock' },
      { name: 'move', label: 'Move to folder' },
    ]);
  });

  it('locks and unlocks from the menu, only after the phone says yes', async () => {
    mockTable.add({ id: 'a', title: 'plain', body: 'words' });
    await renderNotes();

    await hold('a');
    await press('menu-lock');
    await waitFor(() => expect(mockTable.rows[0].locked).toBe(true));
    await waitFor(() => expect(screen.queryByText('words')).toBeNull());

    __auth.result = { success: false, error: 'user_cancel' };
    await hold('a');
    expect(screen.getByText('Unlock')).toBeOnTheScreen();
    await press('menu-lock');
    await waitFor(() => expect(screen.getByText('Note band hi raha.')).toBeOnTheScreen());
    expect(mockTable.rows[0].locked).toBe(true);
    expect(mockTable.rows[0].body).toBe('words');
    expect(__auth.prompts).toEqual(['Note lock karo', 'Note ka lock hatao']);
  });

  it('moves a note to a folder, or to a new one', async () => {
    mockTable.add({ id: 'a', title: 'one', body: 'keep me' });
    mockTable.add({ id: 'b', title: 'two', folder: 'Work' });
    await renderNotes();

    await hold('a');
    await press('menu-move');
    await press('move-to-Work');
    await waitFor(() => expect(mockTable.rows[0].folder).toBe('Work'));
    expect(mockTable.rows[0].body).toBe('keep me');

    await action('a', 'move');
    await press('move-new-folder');
    await type('folder-name', ' Ideas ');
    await press('folder-save');
    await waitFor(() => expect(mockTable.rows[0].folder).toBe('Ideas'));
    expect(mockTable.folders.map((made) => made.name)).toEqual(['Ideas']);
  });
});

describe('folders, sort and Recently Deleted', () => {
  it('keeps only the "⋮" on the screen, and the folder actions inside it', async () => {
    mockTable.add({ id: 'a', title: 'x', folder: 'Work' });
    await renderNotes();
    expect(screen.getByLabelText('More options')).toBeOnTheScreen();
    for (const gone of ['new-folder', 'open-trash', 'rename-folder', 'delete-folder']) {
      expect(screen.queryByTestId(gone)).toBeNull();
    }

    await press('notes-menu');
    expect(screen.queryByTestId('rename-folder')).toBeNull();
    expect(screen.getByTestId('sort-latest').props.accessibilityState.checked).toBe(true);
    await press('notes-menu-sheet-scrim');

    await press('filter-folder-Work');
    await press('notes-menu');
    expect(screen.getByTestId('rename-folder')).toBeOnTheScreen();
    expect(screen.getByTestId('delete-folder')).toBeOnTheScreen();
  });

  it('counts what is in Recently Deleted', async () => {
    mockTable.add({ id: 'a', deleted_at: '2026-11-29T00:00:00Z', title: 'x' });
    mockTable.add({ id: 'b', deleted_at: '2026-11-29T00:00:00Z', title: 'y' });
    await renderNotes();
    await press('notes-menu');
    await waitFor(() => expect(screen.getByTestId('open-trash-count')).toHaveTextContent('2'));
  });

  it('refuses a folder name already taken, whatever the letters', async () => {
    mockTable.add({ id: 'a', title: 'x', folder: 'Work' });
    await renderNotes();
    await press('add-folder');

    for (const [typed, problem] of [
      ['  wORK ', 'Is naam ka folder pehle se hai.'],
      ['sab notes', 'Yeh naam pehle se liya hua hai.'],
      ['   ', 'Folder ka naam likho.'],
    ]) {
      await type('folder-name', typed);
      expect(screen.getByText(problem)).toBeOnTheScreen();
      expect(screen.getByTestId('folder-save')).toBeDisabled();
    }
    expect(mockTable.folders).toEqual([]);
  });

  it('makes an empty folder, renames it and deletes it without losing notes', async () => {
    mockTable.add({ id: 'a', title: 'kept', folder: 'Work' });
    await renderNotes();

    await menu('new-folder');
    await type('folder-name', 'Ideas');
    await press('folder-save');
    await waitFor(() => expect(screen.getByText('Ideas · 0')).toBeOnTheScreen());

    await press('filter-folder-Work');
    await menu('rename-folder');
    await type('folder-name', 'Office');
    await press('folder-save');
    await waitFor(() => expect(screen.getByText('Office · 1')).toBeOnTheScreen());

    await menu('delete-folder');
    await answerAlert('Delete');
    await waitFor(() => expect(screen.queryByTestId('filter-folder-Office')).toBeNull());
    expect(listed()).toEqual(['a']);
    expect(mockTable.rows[0].folder).toBe('Inbox');
  });

  it('remembers the order picked', async () => {
    mockTable.add({ id: 'b', title: 'Beta', updated_at: '2026-02-01T00:00:00Z' });
    mockTable.add({ id: 'a', title: 'Alpha', updated_at: '2026-01-01T00:00:00Z' });
    await renderNotes();
    expect(listed()).toEqual(['b', 'a']);

    await press('sort-toggle');
    await press('sort-title');
    expect(listed()).toEqual(['a', 'b']);

    await renderNotes();
    await waitFor(() => expect(listed()).toEqual(['a', 'b']));
    await press('sort-toggle');
    await press('sort-latest');
  });

  it('restores a deleted note, and deletes forever only after asking', async () => {
    mockTable.add({ id: 'a', title: 'back', deleted_at: '2026-11-29T00:00:00Z' });
    mockTable.add({ id: 'b', title: 'gone', body: 'hidden words', locked: true, deleted_at: '2026-11-30T00:00:00Z' });
    await renderNotes();
    await menu('open-trash');
    await waitFor(() => expect(screen.getByTestId('restore-a')).toBeOnTheScreen());
    expect(screen.queryByText(/hidden words/)).toBeNull();

    await press('restore-a');
    await waitFor(() => expect(mockTable.rows[0].deleted_at).toBeNull());

    // Not on the row itself: behind its "⋮".
    expect(screen.queryByTestId('forever-b')).toBeNull();
    await press('more-b');
    await press('forever-b');
    expect(__auth.prompts).toHaveLength(1);
    expect(mockTable.rows).toHaveLength(2);
    await answerAlert('Delete forever');
    await waitFor(() => expect(mockTable.rows).toHaveLength(1));
    expect(mockTable.rpcs.at(-1)).toEqual({ name: 'delete_forever', args: { p_kind: 'note', p_id: 'b' } });
  });
});
