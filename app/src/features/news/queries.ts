/** "Aaj ki khabar": made once a day by the `ai` function from public RSS feeds, kept in daily_cache. */
import { useDaily } from '@/features/daily/queries';
import { must } from '@/features/daily/validators';
import { callAi } from '@/lib/ai';
import { supabase } from '@/lib/supabase';

import { validateNews, type NewsDigest } from './validators';

async function makeNews(today: string): Promise<NewsDigest> {
  const settings = await supabase.from('user_settings').select('interests').maybeSingle();
  const interests = (settings.data as { interests?: string } | null)?.interests ?? '';
  return callAi('news_digest', { today, interests: interests ? interests.split(',').map((one) => one.trim()).filter(Boolean) : [] }, (raw) =>
    must(validateNews(raw)),
  );
}

export function useNews(today: string) {
  return useDaily('news_digest', today, validateNews, () => makeNews(today), true);
}
