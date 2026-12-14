import { formatDue } from '@/features/tasks/logic';
import { formatINR } from '@/lib/dates';
import { announceAt, occurrenceAfter, type Repeat, type RemindStyle } from '@/lib/repeat';

export type Note = {
  id: string;
  title: string;
  body: string;
  folder: string;
  updated_at: string;
  /** Opened only after the phone's own lock; its text is shown nowhere else. */
  locked?: boolean;
  remind_at?: string | null;
  remind_repeat?: Repeat;
  remind_style?: RemindStyle;
};

export type NoteDraft = Pick<Note, 'title' | 'body' | 'folder'> &
  Partial<Pick<Note, 'locked' | 'remind_at' | 'remind_repeat' | 'remind_style'>>;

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

/** A folder's name kept short enough for a chip. */
export function shortName(name: string): string {
  return name.length > 24 ? `${cut(name, 24)}…` : name;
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
    ...draft,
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

/** A locked note is found by its title only: its words are never read by a search. */
export function matchesQuery(note: { title: string; body: string; locked?: boolean }, q: string): boolean {
  const query = q.trim().toLowerCase();
  return (
    note.title.toLowerCase().includes(query) ||
    (!note.locked && note.body.toLowerCase().includes(query))
  );
}

/** What a note is called in lists, alerts and labels. A locked one never falls back to its text. */
export function noteName(note: { title: string; body: string; locked?: boolean }): string {
  if (note.title) return cut(note.title, 100);
  return note.locked ? 'Locked note' : cut(note.body, 100);
}

// The server sends microseconds; only milliseconds are safe to parse on every engine.
const millis = (instant: string) => instant.replace(/(\.\d{3})\d+/, '$1');

/** Most recently saved first. */
export function sortNotes<T extends { updated_at: string }>(notes: T[]): T[] {
  return [...notes].sort(
    (a, b) => Date.parse(millis(b.updated_at)) - Date.parse(millis(a.updated_at)),
  );
}

export const SORTS = ['latest', 'oldest', 'reminder', 'title'] as const;
export type NoteSort = (typeof SORTS)[number];
export const SORT_LABELS: Record<NoteSort, string> = {
  latest: 'Latest',
  oldest: 'Oldest',
  reminder: 'Reminder time',
  title: 'A to Z',
};

/** When the note next reminds, or did if it was only once; null without a reminder. */
export function nextReminder(note: Pick<Note, 'remind_at' | 'remind_repeat'>, now: number): number | null {
  if (!note.remind_at) return null;
  const at = Date.parse(millis(note.remind_at));
  if (Number.isNaN(at)) return null;
  const repeat = note.remind_repeat ?? 'none';
  return repeat === 'none' ? announceAt(at) : occurrenceAfter(at, repeat, now);
}

export function orderNotes<T extends Note>(notes: T[], sort: NoteSort, now: number = Date.now()): T[] {
  const latest = sortNotes(notes);
  if (sort === 'latest') return latest;
  if (sort === 'oldest') return latest.reverse();
  if (sort === 'title') return latest.sort((a, b) => noteName(a).localeCompare(noteName(b)));
  // Coming reminders first, soonest first; then past ones; then notes without one.
  const rank = (note: T) => {
    const at = nextReminder(note, now);
    if (at === null) return [2, 0];
    return at > now ? [0, at] : [1, -at];
  };
  return latest.sort((a, b) => rank(a)[0] - rank(b)[0] || rank(a)[1] - rank(b)[1]);
}

/** When a note was last saved, in IST: "Today, 5:00 PM", "5 Dec, 9:15 AM". */
export function formatUpdated(updatedAt: string, today: string): string {
  return formatDue(millis(updatedAt), today);
}

/** The folders in use, those made and empty included. Inbox (no folder) is always first. */
export function listFolders(notes: { folder: string }[], made: readonly string[] = []): string[] {
  const names = new Map<string, string>();
  for (const name of [...made, ...notes.map((note) => note.folder)]) {
    if (name !== DEFAULT_FOLDER && !names.has(name.toLowerCase())) names.set(name.toLowerCase(), name);
  }
  return [DEFAULT_FOLDER, ...[...names.values()].sort((a, b) => a.localeCompare(b))];
}

/** How "no folder" reads; the database calls it Inbox. */
export const ALL_NOTES = 'Sab notes';
export const folderLabel = (folder: string) => (folder === DEFAULT_FOLDER ? ALL_NOTES : folder);

/** Why a folder cannot have this name, or null if it can. */
export function folderProblem(name: string, folders: readonly string[]): string | null {
  const wanted = name.trim().toLowerCase();
  if (wanted === '') return 'Folder ka naam likho.';
  if (wanted === DEFAULT_FOLDER.toLowerCase() || wanted === ALL_NOTES.toLowerCase()) {
    return 'Yeh naam pehle se liya hua hai.';
  }
  return folders.some((folder) => folder.toLowerCase() === wanted)
    ? 'Is naam ka folder pehle se hai.'
    : null;
}
