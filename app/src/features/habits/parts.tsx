/** Small pieces of the habit screens. */
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { AppText } from '@/components/ui/AppText';
import { CheckIcon, type Icon } from '@/components/ui/icons';
import { Press } from '@/components/ui/Press';
import { color, motion, radius, size, space, stroke } from '@/theme/theme';
import { useMotion } from '@/theme/useMotion';

/** The last seven days, oldest first: filled when ticked. */
export function WeekDots({ week }: { week: boolean[] }) {
  return (
    <View
      accessible
      accessibilityLabel={`Pichhle 7 din mein ${week.filter(Boolean).length} din kiya`}
      style={styles.dots}>
      {week.map((done, index) => (
        <View key={index} style={[styles.dot, done ? styles.dotDone : styles.dotOpen]} />
      ))}
    </View>
  );
}

type TickProps = { done: boolean; name: string; testID: string; onPress: () => void };

/** The round tick beside a habit. The check springs in; a second tap takes it back. */
export function TickButton({ done, name, testID, onPress }: TickProps) {
  const moving = useMotion();
  const scale = useSharedValue(1);
  useEffect(() => {
    if (!moving || !done) {
      scale.set(1);
      return;
    }
    scale.set(0.4);
    scale.set(withSpring(1, motion.spring.fast));
  }, [done, moving, scale]);
  const pop = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  return (
    <Press
      testID={testID}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: done }}
      accessibilityLabel={name}
      onPress={onPress}
      style={styles.target}>
      {/* Keyed: each fill is its own view, so Android keeps its corners. */}
      {done ? (
        <Animated.View key="done" style={[styles.tick, styles.tickDone, pop]}>
          <CheckIcon size={size.icon} color={color.base} weight="bold" />
        </Animated.View>
      ) : (
        <View key="open" style={[styles.tick, styles.tickOpen]} />
      )}
    </Press>
  );
}

type ChipProps = TickProps & { icon: Icon };

/** A habit on Home: tap to tick today, tap again to take it back. Ticked is solid purple with a check. */
export function HabitChip({ done, name, testID, onPress, icon }: ChipProps) {
  const IconShape = done ? CheckIcon : icon;
  return (
    <Press
      testID={testID}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: done }}
      accessibilityLabel={name}
      onPress={onPress}
      style={[styles.chip, done && styles.chipDone]}>
      <IconShape size={size.iconSmall} color={done ? color.base : color.purple} weight={done ? 'bold' : 'regular'} />
      <AppText variant="label" numberOfLines={1} style={[styles.chipWords, done && styles.chipWordsDone]}>
        {name}
      </AppText>
    </Press>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: size.touch,
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    borderWidth: stroke.control,
    borderColor: color.edge,
    // Filled either way: Android can drop the corners of a view that goes from clear to filled.
    backgroundColor: color.raised,
  },
  chipDone: { backgroundColor: color.purple, borderColor: color.purple },
  chipWords: { flexShrink: 1 },
  chipWordsDone: { color: color.base },
  dots: { flexDirection: 'row', gap: space.xs },
  dot: { width: size.dot, height: size.dot, borderRadius: radius.pill, borderWidth: stroke.control },
  dotDone: { backgroundColor: color.purple, borderColor: color.purple },
  dotOpen: { borderColor: color.edge },
  target: { width: size.touch, height: size.touch, alignItems: 'center', justifyContent: 'center' },
  tick: {
    width: size.tick,
    height: size.tick,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: stroke.mark,
  },
  tickDone: { backgroundColor: color.purple, borderColor: color.purple },
  tickOpen: { borderColor: color.purple },
});
