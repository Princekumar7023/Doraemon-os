/** Learning cards kept by hand, on this phone only. */
import { createSavedList } from '@/lib/saved';

import { validateLearningCard, type LearnCard } from './validators';

const list = createSavedList<LearnCard>({ key: 'learn-saved', parse: validateLearningCard, idOf: (card) => card.title });

export const useSavedCards = list.useList;
export const toggleSavedCard = list.toggle;
export const forgetSavedCards = list.forget;
