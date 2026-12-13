import { use, useEffect, useState, type PropsWithChildren } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { LaunchingContext } from '@/components/ui/launching';
import { motion } from '@/theme/theme';
import { useMotion } from '@/theme/useMotion';

/**
 * A tile that fades and rises into place, a beat after the one above. Without motion it is simply
 * there. Under the splash it is never faded out, so that the page it lifts off is complete: the
 * tile only rises, once the splash has gone.
 */
export function TileEnter({
  index,
  step = motion.home.stepMs,
  style: place,
  children,
}: PropsWithChildren<{ index: number; step?: number; style?: StyleProp<ViewStyle> }>) {
  const moving = useMotion();
  const launching = use(LaunchingContext);
  // Decided once, when the tile is created.
  const [atLaunch] = useState(launching);
  const progress = useSharedValue(moving ? 0 : 1);

  // A plain effect, not a focus event: that must never be what makes a tile visible.
  useEffect(() => {
    if (!moving) progress.set(1);
    else if (!launching) {
      const arrive = withTiming(1, { duration: motion.home.enterMs });
      progress.set(withDelay(index * step, arrive));
    }
  }, [index, step, launching, moving, progress]);

  const style = useAnimatedStyle(() => ({
    opacity: atLaunch ? 1 : progress.get(),
    transform: [{ translateY: (1 - progress.get()) * motion.home.rise }],
  }));

  return <Animated.View style={[place, style]}>{children}</Animated.View>;
}
