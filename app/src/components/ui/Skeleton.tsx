import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { color, motion, radius, size, space } from '@/theme/theme';
import { useMotion } from '@/theme/useMotion';

/** The shape of a list that is still loading. */
export function Skeleton({ rows = 4, testID }: { rows?: number; testID?: string }) {
  const moving = useMotion();
  const opacity = useSharedValue(1);

  useEffect(() => {
    if (!moving) return;
    opacity.set(withRepeat(withTiming(motion.pulseLow, { duration: motion.pulseMs }), -1, true));
    return () => cancelAnimation(opacity);
  }, [moving, opacity]);

  const pulse = useAnimatedStyle(() => ({ opacity: opacity.get() }));

  return (
    <View testID={testID} accessible accessibilityLabel="Load ho raha hai" style={styles.box}>
      <Animated.View style={[styles.list, pulse]}>
        {Array.from({ length: rows }, (_, index) => (
          <View key={index} style={styles.row}>
            <View style={styles.dot} />
            <View style={styles.lines}>
              <View style={styles.line} />
              <View style={[styles.line, styles.short]} />
            </View>
          </View>
        ))}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignSelf: 'stretch', paddingHorizontal: space.xl, paddingVertical: space.md },
  list: { gap: space.xl },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: size.touch },
  dot: {
    width: size.checkbox,
    height: size.checkbox,
    borderRadius: radius.pill,
    backgroundColor: color.raised,
  },
  lines: { flex: 1, gap: space.sm },
  line: { height: space.md, borderRadius: radius.pill, backgroundColor: color.raised, width: '80%' },
  short: { width: '45%', backgroundColor: color.surface },
});
