import { useEffect, useState, type PropsWithChildren } from 'react';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { motion } from '@/theme/theme';
import { useMotion } from '@/theme/useMotion';

const WINDOW_MS = 500;

/**
 * True only just after a list first appears, so that rows scrolled back into view later do not
 * play their entrance again.
 */
export function useEntering(ready: boolean): boolean {
  const [entering, setEntering] = useState(true);
  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => setEntering(false), WINDOW_MS);
    return () => clearTimeout(timer);
  }, [ready]);
  return entering;
}

type Props = PropsWithChildren<{ index: number; entering: boolean }>;

/** A row that arrives a beat after the one above it. Only the first few do. */
export function Enter({ children, index, entering }: Props) {
  const moving = useMotion();
  // Decided once, when the row is created.
  const [animate] = useState(() => moving && entering && index < motion.stagger.max);
  return animate ? <Entrance index={index}>{children}</Entrance> : children;
}

function Entrance({ children, index }: PropsWithChildren<{ index: number }>) {
  const progress = useSharedValue(0);
  const offset = useSharedValue<number>(motion.slide);

  useEffect(() => {
    const delay = index * motion.stagger.stepMs;
    progress.set(withDelay(delay, withTiming(1, { duration: motion.fadeMs })));
    offset.set(withDelay(delay, withSpring(0, motion.spring.standard)));
  }, [index, progress, offset]);

  const style = useAnimatedStyle(() => ({
    opacity: progress.get(),
    transform: [{ translateY: offset.get() }],
  }));

  return <Animated.View style={style}>{children}</Animated.View>;
}
