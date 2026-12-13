/** One tap on a habit, wherever it is shown: the tick, the haptic and the day's celebration. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useState } from 'react';

import { tick as haptic } from '@/components/ui/Press';

import type { HabitStats } from './logic';
import { useTick } from './queries';

const CELEBRATED = 'habits.celebrated';

export function useTicking(today: string) {
  const write = useTick();
  // Counts celebrations: each new number plays one burst.
  const [burst, setBurst] = useState(0);

  const celebrate = async () => {
    try {
      if ((await AsyncStorage.getItem(CELEBRATED)) === today) return;
      await AsyncStorage.setItem(CELEBRATED, today);
    } catch {
      // Without the memory it may play again; no harm.
    }
    setBurst((count) => count + 1);
  };

  const toggle = (one: HabitStats, all: HabitStats[]) => {
    const done = !one.doneToday;
    haptic();
    write.mutate({ habitId: one.habit.id, day: today, done });
    if (done && all.every((other) => other.habit.id === one.habit.id || other.doneToday)) {
      void celebrate();
    }
  };

  return { toggle, burst, error: write.error };
}
