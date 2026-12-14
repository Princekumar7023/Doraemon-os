/**
 * What the Assistant may propose, and the one place where a proposal is saved.
 *
 * The model's answer is untrusted. Only the five action types below exist; every field is checked
 * and bounded, fields the model made up are dropped, nothing can delete or change a saved row, and
 * a meal's calories never come from the model. `applyAction` checks again and is only ever called
 * from a Confirm press.
 */
import { z } from 'zod';

import { cleanDescription, MAX_MEAL_CALORIES } from '@/features/health/validators';
import { knownMacros, NO_MACROS, type MealMacros, type SavedItem } from '@/features/health/meal';
import { validateParsedEntries, type Kind } from '@/features/money/validators';
import { cut, DEFAULT_FOLDER, isGenericTitle, noteFromText, usefulLine } from '@/features/notes/logic';
import { istDayRange, todayIST } from '@/lib/dates';
import { supabase } from '@/lib/supabase';

export const MAX_ACTIONS = 5;
/** One glass from the Assistant: less than the table allows, as the plan asks. */
export const MAX_WATER_ML = 2000;
export const TITLE_MAX = 500;
/** A note the Assistant writes is short; a longer one is typed in Notes. */
export const NOTE_BODY_MAX = 10_000;
export const REPLY_MAX = 2000;
/** A due date is kept only from a year back to five years ahead. */
const DUE_PAST_DAYS = 366;
const DUE_FUTURE_DAYS = 5 * 366;
const DAY_MS = 24 * 60 * 60 * 1000;

export type ProposedAction =
  | { type: 'create_task'; title: string; due_at?: string; priority: 1 | 2 | 3 }
  | { type: 'create_expense'; kind: Kind; amount: number; category: string; note: string; date: string }
  | { type: 'create_note'; title: string; body: string }
  | { type: 'log_water'; ml: number }
  /** No calories: the app works them out from its food table (health/meal.ts). */
  | { type: 'log_meal'; description: string };

export type ActionType = ProposedAction['type'];

/** A meal as it is saved, after its calories came from the food table and Prince confirmed. */
export type MealToSave = {
  type: 'log_meal';
  description: string;
  calories: number;
  estimated: boolean;
  items: SavedItem[];
  macros?: MealMacros;
};

/** What Confirm hands to `applyAction`. */
export type ConfirmedAction = Exclude<ProposedAction, { type: 'log_meal' }> | MealToSave;

// Cut by characters, without a NUL (the database refuses both half an emoji and NUL).
const text = (max: number) =>
  z.string().transform((value) => cut(value.replaceAll('\u0000', '').trim(), max).trim());

const Task = z.object({
  type: z.literal('create_task'),
  title: text(TITLE_MAX).pipe(z.string().min(1)),
  due_at: z.unknown().optional(),
  priority: z.unknown().optional(),
});
const Note = z.object({
  type: z.literal('create_note'),
  title: z.unknown().optional(),
  body: z.unknown().optional(),
});
const Water = z.object({
  type: z.literal('log_water'),
  ml: z.number().int().min(1).max(MAX_WATER_ML),
});
const Meal = z.object({
  type: z.literal('log_meal'),
  description: z.string().transform(cleanDescription).pipe(z.string().min(1)),
});

function cleanDue(value: unknown, today: string): string | undefined {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T/.test(value)) return undefined;
  const time = Date.parse(value);
  if (Number.isNaN(time)) return undefined;
  const start = Date.parse(istDayRange(today).from);
  if (time < start - DUE_PAST_DAYS * DAY_MS || time > start + DUE_FUTURE_DAYS * DAY_MS) return undefined;
  return new Date(time).toISOString();
}

const cleanText = (value: unknown, max: number) =>
  typeof value === 'string' ? cut(value.replaceAll('\u0000', '').trim(), max).trim() : '';

/** One proposal made safe, or null if it cannot be. Also used for what Prince edits. */
export function validateAction(raw: unknown, today: string): ProposedAction | null {
  const type = (raw as { type?: unknown } | null)?.type;
  switch (type) {
    case 'create_task': {
      const parsed = Task.safeParse(raw);
      if (!parsed.success) return null;
      const { title, due_at, priority } = parsed.data;
      const due = cleanDue(due_at, today);
      return {
        type,
        title,
        ...(due ? { due_at: due } : {}),
        priority: priority === 1 || priority === 2 || priority === 3 ? priority : 2,
      };
    }
    case 'create_expense': {
      // The same limits as money typed or spoken on the Money screen.
      const [entry] = validateParsedEntries([raw], today);
      return entry ? { type, ...entry } : null;
    }
    case 'create_note': {
      const parsed = Note.safeParse(raw);
      if (!parsed.success) return null;
      const title = cleanText(parsed.data.title, TITLE_MAX);
      const body = cleanText(parsed.data.body, NOTE_BODY_MAX);
      return title || body ? { type, title, body } : null;
    }
    case 'log_water': {
      const parsed = Water.safeParse(raw);
      return parsed.success ? { type, ml: parsed.data.ml } : null;
    }
    case 'log_meal': {
      const parsed = Meal.safeParse(raw);
      return parsed.success ? { type, description: parsed.data.description } : null;
    }
    default:
      return null;
  }
}

/**
 * A note from the model called "Proposal Note" or the like takes its title from the note's first
 * useful line instead. Not applied to what Prince types into the preview.
 */
function titled(raw: unknown): unknown {
  const note = raw as { type?: unknown; title?: unknown; body?: unknown } | null;
  if (note?.type !== 'create_note') return raw;
  const title = typeof note.title === 'string' ? note.title : '';
  if (!isGenericTitle(usefulLine(title))) return raw;
  const made = noteFromText(cleanText(note.body, NOTE_BODY_MAX));
  return { type: note.type, title: made?.title ?? '', body: made?.body ?? '' };
}

/** The model's `actions`: invalid ones are dropped, and at most MAX_ACTIONS are kept. */
export function validateActions(raw: unknown, today: string): ProposedAction[] {
  if (!Array.isArray(raw)) return [];
  const kept: ProposedAction[] = [];
  for (const item of raw) {
    const action = validateAction(titled(item), today);
    if (action) kept.push(action);
    if (kept.length === MAX_ACTIONS) break;
  }
  return kept;
}

export type AssistantReply = {
  reply: string;
  actions: ProposedAction[];
  /** The question needs facts from the web; `reply` may then be empty. */
  live?: true;
};

/** The validator handed to `callAi`: throws (a bad response) on anything that is not a reply. */
export function parseAssistantReply(raw: unknown, today: string): AssistantReply {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('not an object');
  const { reply, actions, live } = raw as { reply?: unknown; actions?: unknown; live?: unknown };
  if (reply !== undefined && reply !== null && typeof reply !== 'string') throw new Error('bad reply');
  const words = cleanText(reply ?? '', REPLY_MAX);
  const kept = validateActions(actions, today);
  if (!words && kept.length === 0 && live !== true) throw new Error('empty reply');
  return { reply: words, actions: kept, ...(live === true ? { live } : {}) };
}

/** The table each action writes to, so the screens that show it can reload. */
export const TABLE_OF: Record<ActionType, 'tasks' | 'transactions' | 'notes' | 'water_logs' | 'meal_logs'> = {
  create_task: 'tasks',
  create_expense: 'transactions',
  create_note: 'notes',
  log_water: 'water_logs',
  log_meal: 'meal_logs',
};

function checkMeal(meal: MealToSave): MealToSave | null {
  const description = cleanDescription(meal.description);
  const ok =
    description !== '' &&
    Number.isInteger(meal.calories) &&
    meal.calories >= 1 &&
    meal.calories <= MAX_MEAL_CALORIES &&
    typeof meal.estimated === 'boolean' &&
    Array.isArray(meal.items);
  return ok ? { ...meal, description } : null;
}

/** The row to write, checked once more; null if it is not one the app may save. */
function rowFor(action: ConfirmedAction, id: string, today: string): Record<string, unknown> | null {
  if (action?.type === 'log_meal') {
    const meal = checkMeal(action);
    if (!meal) return null;
    const { description, calories, estimated, items } = meal;
    return {
      id,
      description,
      calories,
      estimated,
      ...(items.length ? { items } : {}),
      ...knownMacros({ ...NO_MACROS, ...meal.macros }),
    };
  }
  const safe = validateAction(action, today);
  if (!safe) return null;
  switch (safe.type) {
    case 'create_task':
      return { id, title: safe.title, due_at: safe.due_at ?? null, priority: safe.priority };
    case 'create_expense': {
      const { kind, amount, category, note, date } = safe;
      return { id, kind, amount, category, note, occurred_on: date, source: 'ai' };
    }
    case 'create_note':
      return { id, title: safe.title, body: safe.body, folder: DEFAULT_FOLDER };
    case 'log_water':
      return { id, ml: safe.ml };
    default:
      return null;
  }
}

/** The app's own check refused the proposal; nothing was sent. */
export class InvalidProposalError extends Error {
  name = 'InvalidProposalError';
  constructor() {
    super('Yeh save nahi ho sakta. Edit karke theek karo.');
  }
}

/**
 * Saves one confirmed proposal. Only ever called from a Confirm press. The id is chosen on the
 * phone when the proposal arrives, and the row is written with an upsert on it, so a retry or a
 * double tap cannot save twice. Throws the database error as it came, for `failureText`.
 */
export async function applyAction(action: ConfirmedAction, id: string): Promise<void> {
  const row = rowFor(action, id, todayIST());
  if (!row) throw new InvalidProposalError();
  const { error } = await supabase
    .from(TABLE_OF[action.type])
    .upsert(row, { onConflict: 'id' })
    .select('id')
    .single();
  if (error) throw error;
}
