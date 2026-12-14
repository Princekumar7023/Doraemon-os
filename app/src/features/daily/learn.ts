/** Making a learning card: the interests and the last titles go to the AI, so it does not repeat. */
import { callAi } from '@/lib/ai';
import { supabase } from '@/lib/supabase';

import { latestDaily, type DailyKind } from './cache';
import type { TopicId } from './topics';
import { must, validateLearningCard, validateLearnPayload, type LearnCard, type LearnPayload } from './validators';

export const RECENT_TITLES = 7;
/** The database's default, for when the settings cannot be read. */
const INTERESTS = 'technology, money, health, productivity';

export function nextLearnPayload(card: LearnCard, recent: string[]): LearnPayload {
  return { card, recent: [card.title, ...recent].slice(0, RECENT_TITLES) };
}

export const learnKind = (topic?: TopicId): DailyKind => (topic ? `learning_card:${topic}` : 'learning_card');

async function ownInterests(): Promise<string> {
  const settings = await supabase.from('user_settings').select('interests').maybeSingle();
  return (settings.data as { interests?: string } | null)?.interests ?? INTERESTS;
}

/** A topic picked by hand is the only interest sent; otherwise the user's own are. */
export async function makeLearnCard(today: string, topic?: TopicId): Promise<LearnPayload> {
  const [previous, interests] = await Promise.all([latestDaily(learnKind(topic)), topic ?? ownInterests()]);
  const recent = validateLearnPayload(previous)?.recent ?? [];
  const card = await callAi('learning_card', { today, interests, recentTitles: recent }, (raw) =>
    must(validateLearningCard(raw)),
  );
  return nextLearnPayload(card, recent);
}
