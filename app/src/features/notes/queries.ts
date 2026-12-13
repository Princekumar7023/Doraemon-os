import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { uuid } from 'expo';

import { supabase } from '@/lib/supabase';

import {
  cleanDraft,
  listFolders,
  matchesQuery,
  noteFromText,
  noteProblem,
  sortNotes,
  type Note,
  type NoteDraft,
} from './logic';

/** The id is chosen on the phone before the first attempt, so a retry cannot save twice. */
export type NoteInput = NoteDraft & { id: string };

const KEY = ['notes'] as const;
const COLUMNS = 'id, title, body, folder, updated_at';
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

/** Notes, newest first; all folders unless one is given. */
export function useNotes(folder?: string, q = '') {
  return useQuery({
    queryKey: KEY,
    queryFn: fetchNotes,
    select: (notes) =>
      sortNotes(
        notes.filter(
          (note) => (folder === undefined || note.folder === folder) && matchesQuery(note, q),
        ),
      ),
  });
}

export function useFolders() {
  return useQuery({ queryKey: KEY, queryFn: fetchNotes, select: listFolders });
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

/** Saves text, its first line as the title, into Inbox unless told otherwise. Blank saves nothing. */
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

/** Soft delete: the row stays in the database with `deleted_at` set. */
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
    onSettled: () => reloadWhenIdle(client),
  });
}
