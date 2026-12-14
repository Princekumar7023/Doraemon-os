/** Saved stories, kept on this phone only. */
import { createSavedList } from '@/lib/saved';

import { SavedStory, tidy, type Story } from './validators';

const list = createSavedList<Story>({
  key: 'news-bookmarks',
  parse: (raw) => {
    const parsed = SavedStory.safeParse(raw);
    return parsed.success ? tidy(parsed.data) : null;
  },
  idOf: (story) => story.link,
});

export const useBookmarks = list.useList;
export const toggleBookmark = list.toggle;
export const forgetBookmarks = list.forget;
