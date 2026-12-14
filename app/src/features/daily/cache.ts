/**
 * One made-by-AI thing per kind per day, in `daily_cache`. What is stored is checked again when it
 * is read, so an old shape is simply made anew.
 */
import { supabase } from '@/lib/supabase';

export type DailyKind = 'briefing' | 'learning_card' | 'news_digest';

async function readDaily(kind: DailyKind, day: string): Promise<unknown> {
  // RLS limits this to the signed-in user's own rows.
  const { data, error } = await supabase
    .from('daily_cache')
    .select('payload')
    .eq('kind', kind)
    .eq('day', day)
    .maybeSingle();
  if (error) throw error;
  return data?.payload ?? null;
}

/** The newest stored payload of a kind, whatever its day. */
export async function latestDaily(kind: DailyKind): Promise<unknown> {
  const { data, error } = await supabase
    .from('daily_cache')
    .select('payload')
    .eq('kind', kind)
    .order('day', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data?.payload ?? null;
}

type Options<T> = {
  validate: (raw: unknown) => T | null;
  /** Make a new one even when there is one. */
  force?: boolean;
};

export async function getOrCreateDaily<T>(
  kind: DailyKind,
  day: string,
  generate: () => Promise<T>,
  { validate, force }: Options<T>,
): Promise<T> {
  if (!force) {
    const kept = validate(await readDaily(kind, day));
    if (kept !== null) return kept;
  }
  const made = await generate();
  const { error } = await supabase
    .from('daily_cache')
    .upsert({ kind, day, payload: made }, { onConflict: 'user_id,kind,day' });
  // The AI call is already spent: what it made is shown even if it could not be kept.
  if (error) console.warn(`[doraemon] daily cache not saved: ${error.message}`);
  return made;
}
