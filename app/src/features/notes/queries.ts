import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { uuid } from 'expo';

import { TRASH_KEY } from '@/features/trash/key';
import { supabase } from '@/lib/supabase';

import {
  cleanDraft,
  listFolders,
  matchesQuery,
  noteFromText,
  noteProblem,
  orderNotes,
  type Note,
  type NoteDraft,
  type NoteSort,
} from './logic';

/** The id is chosen on the phone before the first attempt, so a retry cannot save twice. */
export type NoteInput = NoteDraft & { id: string };

const KEY = ['notes'] as const;
const FOLDERS_KEY = ['note_folders'] as const;
const COLUMNS = 'id, title, body, folder, updated_at, locked, remind_at, remind_repeat, remind_style';
const WRITE = { mutationKey: KEY, scope: { id: 'notes' } };

// Newest first, so a cap only ever cuts the oldest notes.
const MAX_ROWS = 1000;

async function fetchNotes(): Promise<Note[]> {
  const { data, error } = await supabase
    .from('notes')
    .select(COLUMNS)
    .is('deleted_at', null)
    .order('updated_at', { ascending: false })
    .limit(MAX_ROWS);
  if (error) throw error;
  return data as Note[];
}

async function fetchFolders(): Promise<string[]> {
  const { data, error } = await supabase.from('note_folders').select('name').is('deleted_at', null);
  if (error) throw error;
  return (data as { name: string }[]).map((row) => row.name);
}

/** Notes, newest first; all folders unless one is given. */
export function useNotes(folder?: string, q = '', sort: NoteSort = 'latest') {
  return useQuery({
    queryKey: KEY,
    queryFn: fetchNotes,
    select: (notes) =>
      orderNotes(
        notes.filter(
          (note) => (folder === undefined || note.folder === folder) && matchesQuery(note, q),
        ),
        sort,
      ),
  });
}

/**
 * The folders, with how many notes each has (by lower-case name) and the total. If the made
 * folders cannot be read, the ones that notes are in still show.
 */
export function useFolders() {
  const notes = useQuery({ queryKey: KEY, queryFn: fetchNotes });
  const made = useQuery({ queryKey: FOLDERS_KEY, queryFn: fetchFolders });
  if (!notes.data) return { data: undefined, counts: new Map<string, number>(), total: 0 };
  const counts = new Map<string, number>();
  for (const note of notes.data) {
    const name = note.folder.toLowerCase();
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return { data: listFolders(notes.data, made.data), counts, total: notes.data.length };
}

/** Creates the note with this id, or replaces its text if it already exists. */
async function saveNote({ id, ...draft }: NoteInput): Promise<Note> {
  const problem = noteProblem(draft);
  if (problem) throw new Error(`Note not saved: ${problem}`);
  const { data, error } = await supabase
    .from('notes')
    .upsert({ id, ...cleanDraft(draft, []) }, { onConflict: 'id' })
    .select(COLUMNS)
    .single();
  if (error) throw error;
  return data as Note;
}

/** Saves text, its first useful line as the title, into Inbox unless told otherwise. */
export async function quickCapture(
  text: string,
  id: string = uuid.v4(),
  folder?: string,
): Promise<Note | null> {
  const draft = noteFromText(text);
  return draft && saveNote({ id, ...draft, ...(folder && { folder }) });
}

/** Changes the cached list, if it has been loaded. */
function edit(client: QueryClient, change: (notes: Note[]) => Note[]) {
  client.setQueryData<Note[]>(KEY, (notes) => notes && change(notes));
}

// Reload from the server after the last pending write; earlier ones would bring back old rows.
function reloadWhenIdle(client: QueryClient) {
  if (client.isMutating({ mutationKey: KEY }) === 1) {
    void client.invalidateQueries({ queryKey: KEY });
  }
}

function useNoteWrite<V>(write: (variables: V) => Promise<Note | null>) {
  const client = useQueryClient();
  return useMutation({
    ...WRITE,
    mutationFn: write,
    onMutate: () => client.cancelQueries({ queryKey: KEY }),
    onSuccess: (saved) => {
      if (saved) edit(client, (notes) => [saved, ...notes.filter((n) => n.id !== saved.id)]);
    },
    onSettled: () => reloadWhenIdle(client),
  });
}

export function useSaveNote() {
  return useNoteWrite(saveNote);
}

export function useQuickCapture() {
  return useNoteWrite(({ text, id, folder }: { text: string; id: string; folder?: string }) =>
    quickCapture(text, id, folder),
  );
}

/** Soft delete: the row stays in the database, and in Recently Deleted, with `deleted_at` set. */
export function useDeleteNote() {
  const client = useQueryClient();
  return useMutation({
    ...WRITE,
    mutationFn: async (note: Note) => {
      // Asking for the row back makes "nothing was updated" an error, not a silent success.
      const { error } = await supabase
        .from('notes')
        .update({ deleted_at: new Date().toISOString() })
        .eq('id', note.id)
        .select('id')
        .single();
      if (error) throw error;
    },
    onMutate: async (note) => {
      await client.cancelQueries({ queryKey: KEY });
      edit(client, (notes) => notes.filter((n) => n.id !== note.id));
    },
    onError: (_error, note) =>
      edit(client, (notes) => [...notes.filter((n) => n.id !== note.id), note]),
    onSettled: () => {
      reloadWhenIdle(client);
      void client.invalidateQueries({ queryKey: [TRASH_KEY] });
    },
  });
}

/** Brings a just-deleted note back: the "Undo" of a delete. */
export function useRestoreNote() {
  const client = useQueryClient();
  return useMutation({
    ...WRITE,
    mutationFn: async (note: Note) => {
      const { error } = await supabase
        .from('notes')
        .update({ deleted_at: null })
        .eq('id', note.id)
        .select('id')
        .single();
      if (error) throw error;
    },
    onMutate: async (note) => {
      await client.cancelQueries({ queryKey: KEY });
      edit(client, (notes) => [...notes.filter((n) => n.id !== note.id), note]);
    },
    onError: (_error, note) => edit(client, (notes) => notes.filter((n) => n.id !== note.id)),
    onSettled: () => {
      reloadWhenIdle(client);
      void client.invalidateQueries({ queryKey: [TRASH_KEY] });
    },
  });
}

/** Changes only the lock or the folder, leaving the words as the database has them. */
export function useEditNote() {
  return useNoteWrite(async ({ id, ...patch }: { id: string; locked?: boolean; folder?: string }) => {
    const { data, error } = await supabase
      .from('notes')
      .update(patch)
      .eq('id', id)
      .select(COLUMNS)
      .single();
    if (error) throw error;
    return data as Note;
  });
}

function useFolderWrite<V>(write: (variables: V) => PromiseLike<{ error: unknown }>) {
  const client = useQueryClient();
  return useMutation({
    mutationKey: FOLDERS_KEY,
    scope: { id: 'notes' },
    mutationFn: async (variables: V) => {
      const { error } = await write(variables);
      if (error) throw error;
    },
    onSettled: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: FOLDERS_KEY }),
        client.invalidateQueries({ queryKey: KEY }),
      ]),
  });
}

export function useCreateFolder() {
  return useFolderWrite(({ id, name }: { id: string; name: string }) =>
    supabase.from('note_folders').upsert({ id, name: name.trim() }, { onConflict: 'id' }),
  );
}

/** Its notes move with it, in one database step. */
export function useRenameFolder() {
  return useFolderWrite(({ from, to }: { from: string; to: string }) =>
    supabase.rpc('rename_note_folder', { p_old: from, p_new: to.trim() }),
  );
}

/** Its notes are kept, without a folder. */
export function useDeleteFolder() {
  return useFolderWrite((name: string) => supabase.rpc('delete_note_folder', { p_name: name }));
}
