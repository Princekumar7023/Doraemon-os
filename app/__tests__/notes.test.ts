/** Note rules, quick capture and data hooks, against an in-memory table. */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { createElement, type PropsWithChildren } from 'react';

import {
  BODY_MAX,
  cleanDraft,
  formatUpdated,
  listFolders,
  matchesQuery,
  noteFromText,
  noteProblem,
  sortNotes,
} from '@/features/notes/logic';
import {
  quickCapture,
  useDeleteNote,
  useNotes,
  useSaveNote,
} from '@/features/notes/queries';

import { createFakeNotesTable } from '../test-utils/fake-notes-table';

const mockTable = createFakeNotesTable();
jest.mock('@/lib/supabase', () => ({
  supabase: { from: (name: string) => mockTable.from(name) },
}));

const ID = '11111111-1111-4111-8111-111111111111';
const draft = (fields: Partial<{ title: string; body: string; folder: string }> = {}) => ({
  title: '',
  body: '',
  folder: 'Inbox',
  ...fields,
});

beforeEach(() => mockTable.reset());

describe('matchesQuery', () => {
  const note = { title: 'Gym plan', body: 'legs' };

  it.each([
    ['GYM', true],
    ['LEGS', true],
    ['yoga', false],
    ['', true],
    ['   ', true],
    [' plan ', true],
  ])('query %p matches: %p', (query, expected) => {
    expect(matchesQuery(note, query)).toBe(expected);
  });
});

describe('noteFromText', () => {
  it('takes the first line as the title and the rest as the body', () => {
    expect(noteFromText('Idea: app\nmore text')).toEqual(
      draft({ title: 'Idea: app', body: 'more text' }),
    );
  });

  it('ignores blank lines around the title, and keeps the indentation of the body', () => {
    expect(noteFromText('\n\n  Shopping  \r\n\r\n  - milk\r\n  - eggs\n\n')).toEqual(
      draft({ title: 'Shopping', body: '  - milk\n  - eggs' }),
    );
  });

  it.each(['', '   ', ' \n\t\n '])('is null for %p', (text) => {
    expect(noteFromText(text)).toBeNull();
  });

  it('loses nothing when the first line is too long for a title', () => {
    const text = `${'a'.repeat(700)}\nsecond line`;
    expect(noteFromText(text)).toEqual(draft({ title: 'a'.repeat(500), body: text }));
  });

  it('does not cut an emoji in half', () => {
    const made = noteFromText(`${'a'.repeat(499)}😀 end`)!;
    expect(made.title).toBe('a'.repeat(499));
  });
});

describe('noteProblem', () => {
  it.each([
    [draft(), 'empty'],
    [draft({ title: '  ', body: ' \n\n ' }), 'empty'],
    [draft({ title: 'x' }), null],
    [draft({ body: 'x' }), null],
    [draft({ body: 'x'.repeat(BODY_MAX) }), null],
    [draft({ body: 'x'.repeat(BODY_MAX + 1) }), 'too-long'],
  ])('%#: gives %p', (value, expected) => {
    expect(noteProblem(value)).toBe(expected);
  });
});

describe('cleanDraft', () => {
  it('trims the title and folder and keeps the body as typed', () => {
    expect(cleanDraft(draft({ title: ' T ', body: '  indented\n', folder: ' Work ' }), [])).toEqual(
      draft({ title: 'T', body: '  indented\n', folder: 'Work' }),
    );
  });

  it('uses Inbox for a blank folder and drops a blank body', () => {
    expect(cleanDraft(draft({ title: 'T', body: ' \n ', folder: '   ' }), [])).toEqual(
      draft({ title: 'T' }),
    );
  });

  it('reuses an existing folder written in another case', () => {
    expect(cleanDraft(draft({ title: 'T', folder: 'work' }), ['Inbox', 'Work']).folder).toBe('Work');
  });
});

describe('listFolders', () => {
  it('lists each folder once, Inbox first', () => {
    const notes = ['Work', 'Ideas', 'Work'].map((folder) => ({ folder }));
    expect(listFolders(notes)).toEqual(['Inbox', 'Ideas', 'Work']);
  });
});

describe('dates', () => {
  it('orders newest first by instant, whatever the offset is written as', () => {
    const at = (id: string, updated_at: string) => ({ id, updated_at });
    const notes = [
      at('old', '2026-12-01T00:00:00+00:00'),
      at('new', '2026-12-02T00:00:00.000001+00:00'),
      at('mid', '2026-12-01T23:00:00.000Z'),
    ];
    expect(sortNotes(notes).map((n) => n.id)).toEqual(['new', 'mid', 'old']);
  });

  it.each([
    // 00:15 IST on 1 December is still 30 November in UTC.
    ['2026-11-30T18:45:00.123456+00:00', 'Today, 12:15 AM'],
    ['2026-11-30T18:00:00+00:00', '30 Nov, 11:30 PM'],
    ['2025-12-05T09:30:00+00:00', '5 Dec 2025, 3:00 PM'],
  ])('shows %s in IST as %p', (updatedAt, label) => {
    expect(formatUpdated(updatedAt, '2026-12-01')).toBe(label);
  });
});

describe('quickCapture', () => {
  it('saves into Inbox with the first line as the title', async () => {
    await quickCapture('Idea: app\nmore text');

    expect(mockTable.writes()).toHaveLength(1);
    expect(mockTable.writes()[0].payload).toEqual({
      id: expect.any(String),
      title: 'Idea: app',
      body: 'more text',
      folder: 'Inbox',
    });
    expect(mockTable.rows).toHaveLength(1);
  });

  it('writes nothing for blank text', async () => {
    await expect(quickCapture('  \n  ')).resolves.toBeNull();
    expect(mockTable.writes()).toEqual([]);
  });

  it('saves once when retried with the same id', async () => {
    await quickCapture('once', ID);
    await quickCapture('once', ID);
    expect(mockTable.rows).toHaveLength(1);
  });

  it('saves very long text without losing any of it', async () => {
    const text = 'word '.repeat(10_000).trim();
    await quickCapture(text);
    expect(mockTable.rows[0].body).toBe(text);
  });

  it('rejects when the server cannot be reached', async () => {
    mockTable.error = { message: 'offline' };
    await expect(quickCapture('keep me')).rejects.toEqual({ message: 'offline' });
  });
});

describe('note hooks', () => {
  let client: QueryClient;
  const wrapper = ({ children }: PropsWithChildren) =>
    createElement(QueryClientProvider, { client }, children);

  const setup = async (folder?: string, q?: string) => {
    const hooks = await renderHook(
      () => ({ list: useNotes(folder, q), save: useSaveNote(), remove: useDeleteNote() }),
      { wrapper },
    );
    await waitFor(() => expect(hooks.result.current.list.isPending).toBe(false));
    return hooks;
  };
  const titles = (notes?: { title: string }[]) => notes?.map((note) => note.title);

  beforeEach(() => {
    client = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } },
    });
  });

  afterEach(() => client.clear());

  it('useNotes gives the newest first and leaves out soft-deleted notes', async () => {
    mockTable.add({ title: 'older', updated_at: '2026-12-01T00:00:00Z' });
    mockTable.add({ title: 'newer', updated_at: '2026-12-02T00:00:00Z' });
    mockTable.add({ title: 'gone', deleted_at: '2026-12-03T00:00:00Z' });
    const { result } = await setup();
    expect(titles(result.current.list.data)).toEqual(['newer', 'older']);
  });

  it('useNotes filters by folder and search', async () => {
    mockTable.add({ title: 'Gym plan', body: 'legs', folder: 'Health' });
    mockTable.add({ title: 'Diet', folder: 'Health' });
    mockTable.add({ title: 'Leg of the trip', folder: 'Inbox' });
    const { result } = await setup('Health', 'LEG');
    expect(titles(result.current.list.data)).toEqual(['Gym plan']);
  });

  it('useSaveNote creates a note, leaving user_id and the dates to the database', async () => {
    const { result } = await setup();

    await act(async () => {
      await result.current.save.mutateAsync({ id: ID, ...draft({ title: 'T', body: 'B' }) });
    });

    expect(mockTable.writes()[0].payload).toEqual({ id: ID, title: 'T', body: 'B', folder: 'Inbox' });
    await waitFor(() => expect(titles(result.current.list.data)).toEqual(['T']));
  });

  it('useSaveNote changes an existing note instead of adding one, and moves it to the top', async () => {
    mockTable.add({ id: ID, title: 'first', updated_at: '2026-01-01T00:00:00Z' });
    mockTable.add({ title: 'second', updated_at: '2026-02-01T00:00:00Z' });
    const { result } = await setup();

    await act(async () => {
      await result.current.save.mutateAsync({ id: ID, ...draft({ title: 'edited' }) });
    });

    expect(mockTable.rows).toHaveLength(2);
    await waitFor(() => expect(titles(result.current.list.data)).toEqual(['edited', 'second']));
  });

  it('useSaveNote refuses an empty note', async () => {
    const { result } = await setup();

    await act(async () => {
      await expect(
        result.current.save.mutateAsync({ id: ID, ...draft({ title: ' ', body: '\n' }) }),
      ).rejects.toThrow();
    });

    expect(mockTable.writes()).toEqual([]);
  });

  it('useDeleteNote only sets deleted_at', async () => {
    mockTable.add({ title: 'bye' });
    const { result } = await setup();

    await act(async () => {
      await result.current.remove.mutateAsync(result.current.list.data![0]);
    });

    expect(mockTable.rows).toHaveLength(1);
    expect(mockTable.rows[0].deleted_at).not.toBeNull();
    await waitFor(() => expect(result.current.list.data).toEqual([]));
  });

  it('useDeleteNote brings the note back when saving fails', async () => {
    mockTable.add({ title: 'stays' });
    const { result } = await setup();
    mockTable.error = { message: 'offline' };

    await act(async () => {
      result.current.remove.mutate(result.current.list.data![0]);
    });

    await waitFor(() => expect(result.current.remove.isError).toBe(true));
    expect(titles(result.current.list.data)).toEqual(['stays']);
  });
});

describe('the title of a captured note', () => {
  it('skips generic headings and takes the first useful line', () => {
    expect(noteFromText('Proposal Note\nDentist ko call karna\nshaam ko')).toEqual(
      expect.objectContaining({ title: 'Dentist ko call karna', body: 'shaam ko' }),
    );
    expect(noteFromText('# Note:\n\n- milk\n- eggs')).toEqual(
      expect.objectContaining({ title: 'milk', body: '- eggs' }),
    );
    expect(noteFromText('Note: gas cylinder book karo')).toEqual(
      expect.objectContaining({ title: 'gas cylinder book karo', body: '' }),
    );
  });

  it('keeps a note that is only a generic word, without calling it that', () => {
    expect(noteFromText('notes')).toEqual(expect.objectContaining({ title: '', body: 'notes' }));
  });

  it('keeps real titles that merely contain the word', () => {
    expect(noteFromText('Note on taxes')).toEqual(expect.objectContaining({ title: 'Note on taxes' }));
  });
});
