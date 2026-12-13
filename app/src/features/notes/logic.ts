import { formatDue } from '@/features/tasks/logic';
import { formatINR } from '@/lib/dates';

export type Note = {
  id: string;
  title: string;
  body: string;
  folder: string;
  updated_at: string;
};

export type NoteDraft = Pick<Note, 'title' | 'body' | 'folder'>;

// The database's limits (supabase/migrations).
export const TITLE_MAX = 500;
export const BODY_MAX = 100_000;
export const FOLDER_MAX = 100;
export const DEFAULT_FOLDER = 'Inbox';

/** The first `max` characters, without leaving half an emoji at the end. */
export function cut(text: string, max: number): string {
  if (text.length <= max) return text;
  return text.slice(0, max).replace(/[\uD800-\uDBFF]$/, '');
}

/** Why the note cannot be saved, or null if it can. */
export function noteProblem(draft: NoteDraft): 'empty' | 'too-long' | null {
  if (draft.title.trim() === '' && draft.body.trim() === '') return 'empty';
  return draft.body.length > BODY_MAX ? 'too-long' : null;
}

export function tooLongMessage(length: number): string {
  const count = (n: number) => formatINR(n).replace(/^₹/, '');
  return `Bahut lamba hai: ${count(length)} / ${count(BODY_MAX)} characters.`;
}

/** The draft as it is saved. `folders` are the ones in use, so "work" joins "Work". */
export function cleanDraft(draft: NoteDraft, folders: readonly string[]): NoteDraft {
  const folder = draft.folder.trim() || DEFAULT_FOLDER;
  const lower = folder.toLowerCase();
  return {
    title: draft.title.trim(),
    body: draft.body.trim() === '' ? '' : draft.body,
    folder: folders.find((name) => name.toLowerCase() === lower) ?? folder,
  };
}

// Words that name the thing and say nothing about it: "Note", "Proposal Note", "Mera note 2".
const GENERIC =
  /^(?:(?:my|new|naya|nayi|quick|proposal|proposed|untitled|mera|meri|ek) )*(?:note|notes|proposal|untitled|title|memo|no title)(?: \d+)?$/;

/** True when a line cannot serve as a title: nothing but punctuation, or a generic word. */
export function isGenericTitle(text: string): boolean {
  const bare = text.toLowerCase().replace(/[\s:;.,!?\-–—_#*•()[\]{}"'`|~<>=+/\\]+/g, ' ').trim();
  return bare === '' || GENERIC.test(bare);
}

/** A line without list marks and labels such as "Note:", as it would read in a title. */
export function usefulLine(line: string): string {
  return line
    .trim()
    .replace(/^(?:(?:#{1,6}|[-*•–—>])\s+|\d{1,2}[.)]\s+|\[[ xX]?\]\s*)+/, '')
    .replace(/^(?:(?:new|quick|proposal|my) )?(?:notes?|title)\s*[:\-–—]\s+/i, '')
    .trim();
}

/**
 * A quick capture: the first useful line is the title, what follows is the body. Generic lines
 * above it are only headings and are left out. Null if blank.
 */
export function noteFromText(text: string): NoteDraft | null {
  // Blank lines before and after go, but the indentation of the lines that stay is kept.
  const kept = text.replace(/\r\n?/g, '\n').replace(/^\s*\n/, '').trimEnd();
  if (kept === '') return null;

  const lines = kept.split('\n');
  const at = lines.findIndex((line) => !isGenericTitle(usefulLine(line)));
  if (at === -1) return { title: '', body: kept.trim(), folder: DEFAULT_FOLDER };

  const title = usefulLine(lines[at]);
  // A line too long to be a title stays whole in the body, so nothing is lost.
  const body =
    title.length > TITLE_MAX ? kept.trim() : lines.slice(at + 1).join('\n').replace(/^\s*\n/, '');
  return { title: cut(title, TITLE_MAX), body, folder: DEFAULT_FOLDER };
}

export function matchesQuery(note: { title: string; body: string }, q: string): boolean {
  const query = q.trim().toLowerCase();
  return note.title.toLowerCase().includes(query) || note.body.toLowerCase().includes(query);
}

// The server sends microseconds; only milliseconds are safe to parse on every engine.
const millis = (instant: string) => instant.replace(/(\.\d{3})\d+/, '$1');

/** Most recently saved first. */
export function sortNotes<T extends { updated_at: string }>(notes: T[]): T[] {
  return [...notes].sort(
    (a, b) => Date.parse(millis(b.updated_at)) - Date.parse(millis(a.updated_at)),
  );
}

/** When a note was last saved, in IST: "Today, 5:00 PM", "5 Dec, 9:15 AM". */
export function formatUpdated(updatedAt: string, today: string): string {
  return formatDue(millis(updatedAt), today);
}

/** The folders in use. Inbox is always there, and first. */
export function listFolders(notes: { folder: string }[]): string[] {
  const names = new Set(notes.map((note) => note.folder));
  names.delete(DEFAULT_FOLDER);
  return [DEFAULT_FOLDER, ...[...names].sort((a, b) => a.localeCompare(b))];
}
