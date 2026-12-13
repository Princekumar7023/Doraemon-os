/** Making a learning card: the interests and the last titles go to the AI, so it does not repeat. */
import { callAi } from '@/lib/ai';
import { supabase } from '@/lib/supabase';

import { latestDaily } from './cache';
import { must, validateLearningCard, validateLearnPayload, type LearnCard, type LearnPayload } from './validators';

export const RECENT_TITLES = 7;
/** The database's default, for when the settings cannot be read. */
const INTERESTS = 'technology, money, health, productivity';

export function nextLearnPayload(card: LearnCard, recent: string[]): LearnPayload {
  return { card, recent: [card.title, ...recent].slice(0, RECENT_TITLES) };
}

export async function makeLearnCard(today: string): Promise<LearnPayload> {
  const [previous, settings] = await Promise.all([
    latestDaily('learning_card'),
    supabase.from('user_settings').select('interests').maybeSingle(),
  ]);
  const recent = validateLearnPayload(previous)?.recent ?? [];
  const interests = (settings.data as { interests?: string } | null)?.interests ?? INTERESTS;
  const card = await callAi('learning_card', { today, interests, recentTitles: recent }, (raw) =>
    must(validateLearningCard(raw)),
  );
  return nextLearnPayload(card, recent);
}
