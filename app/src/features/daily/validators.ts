/** What the AI (or the stored copy of its answer) must look like before it is shown. */
import { cut } from '@/features/notes/logic';

export type Briefing = { lines: string[]; nudge: string };
export type LearnCard = { topic: string; title: string; lines: string[] };
/** What is stored for the day: the card, and the titles not to show again. */
export type LearnPayload = { card: LearnCard; recent: string[] };

const BRIEFING_LINES = 3;
const CARD_LINES = 3;
const LINE_MAX = 220;
const NUDGE_MAX = 160;
const TOPIC_MAX = 30;
const TITLE_MAX = 80;

const words = (value: unknown, max: number) =>
  typeof value === 'string' ? cut(value.replace(/\s+/g, ' ').trim(), max).trim() : '';

/** The first `most` lines; null if the list is not all words. */
function linesOf(value: unknown, most: number): string[] | null {
  if (!Array.isArray(value) || value.some((line) => typeof line !== 'string')) return null;
  return value
    .map((line) => words(line, LINE_MAX))
    .filter(Boolean)
    .slice(0, most);
}

export function validateBriefing(raw: unknown): Briefing | null {
  const { lines, nudge } = (raw ?? {}) as Record<string, unknown>;
  const kept = linesOf(lines, BRIEFING_LINES);
  const push = words(nudge, NUDGE_MAX);
  return kept?.length && push ? { lines: kept, nudge: push } : null;
}

export function validateLearningCard(raw: unknown): LearnCard | null {
  const { topic, title, lines } = (raw ?? {}) as Record<string, unknown>;
  const card = {
    topic: words(topic, TOPIC_MAX),
    title: words(title, TITLE_MAX),
    lines: linesOf(lines, CARD_LINES),
  };
  if (!card.topic || !card.title || !card.lines || card.lines.length < 2) return null;
  return { topic: card.topic, title: card.title, lines: card.lines };
}

export function validateLearnPayload(raw: unknown): LearnPayload | null {
  const { card, recent } = (raw ?? {}) as Record<string, unknown>;
  const kept = validateLearningCard(card);
  if (!kept || !Array.isArray(recent)) return null;
  return { card: kept, recent: recent.filter((title): title is string => typeof title === 'string') };
}

/** For `callAi`, which wants a validator that throws. */
export function must<T>(value: T | null): T {
  if (value === null) throw new Error('unexpected shape');
  return value;
}
