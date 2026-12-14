import { useEffect } from 'react';
import { useSharedValue, withTiming } from 'react-native-reanimated';

import { motion } from '@/theme/theme';

/** Goes from 0 to 1 once, from the moment the shape is on screen. */
export function useFill(moving: boolean) {
  const progress = useSharedValue(moving ? 0 : 1);
  useEffect(() => {
    progress.set(moving ? withTiming(1, { duration: motion.countUpMs }) : 1);
  }, [moving, progress]);
  return progress;
}
