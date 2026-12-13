/**
 * A short burst of dots from the middle of its parent, for one second. Under reduce-motion (and in
 * tests) there is nothing: the full ring says it.
 */
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { color, motion, radius, size } from '@/theme/theme';
import { useMotion } from '@/theme/useMotion';

const DOTS = 12;
const PAINTS = [color.purple, color.gold, color.text];

/** `run` is a count: each time it goes up, one burst plays. */
export function Celebration({ run }: { run: number }) {
  const moving = useMotion();
  // The run that has finished playing.
  const [over, setOver] = useState(run);

  useEffect(() => {
    if (run === over) return;
    const timer = setTimeout(() => setOver(run), motion.celebrateMs);
    return () => clearTimeout(timer);
  }, [run, over]);

  if (!moving || run <= over) return null;
  return (
    <View
      testID="celebration"
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={styles.middle}>
      {Array.from({ length: DOTS }, (_, index) => (
        <Dot key={`${run}-${index}`} index={index} />
      ))}
    </View>
  );
}

function Dot({ index }: { index: number }) {
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.set(withTiming(1, { duration: motion.celebrateMs }));
  }, [progress]);
  const angle = (index / DOTS) * 2 * Math.PI;
  const x = Math.cos(angle) * size.burst * (index % 2 === 0 ? 1 : 0.7);
  const y = Math.sin(angle) * size.burst * (index % 2 === 0 ? 1 : 0.7);
  const style = useAnimatedStyle(() => {
    const out = 1 - (1 - progress.get()) ** 3;
    return { opacity: 1 - progress.get(), transform: [{ translateX: x * out }, { translateY: y * out }] };
  });
  return <Animated.View style={[styles.dot, { backgroundColor: PAINTS[index % PAINTS.length] }, style]} />;
}

const styles = StyleSheet.create({
  middle: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', width: size.dot, height: size.dot, borderRadius: radius.pill },
});
