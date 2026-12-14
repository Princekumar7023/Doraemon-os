import type { PropsWithChildren, ReactNode } from 'react';
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { motion, radius, space, stroke, tileTint, type TileTone } from '@/theme/theme';
import { useMotion } from '@/theme/useMotion';

import { tick } from './Press';

type Props = PropsWithChildren<{
  tone: TileTone;
  onPress: () => void;
  accessibilityLabel?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
  /**
   * Shown under the button, inside the tile. A tap here opens the same thing, but a screen reader
   * can stop on each part of it, which it cannot inside a button.
   */
  detail?: ReactNode;
}>;

/** A dark block in its category's colour. It squishes under the finger, its corners tighten, and it springs back. */
export function Tile({ children, tone, onPress, accessibilityLabel, testID, style, detail }: Props) {
  const moving = useMotion();
  const pressed = useSharedValue(0);
  const squish = useAnimatedStyle(() => ({
    borderRadius: radius.card - pressed.get() * (radius.card - radius.cardPressed),
    transform: [{ scale: 1 - pressed.get() * (1 - motion.pressScale) }],
  }));

  const press = {
    // Waits a moment, so that a scroll that starts on a tile does not press it.
    unstable_pressDelay: motion.pressDelayMs,
    onPress: () => {
      tick();
      onPress();
    },
    onPressIn: () => {
      if (moving) pressed.set(withSpring(1, motion.spring.standard));
    },
    onPressOut: () => {
      if (moving) pressed.set(withSpring(0, motion.spring.standard));
    },
  };

  return (
    <Animated.View style={[styles.tile, { backgroundColor: tileTint[tone].fill, borderColor: tileTint[tone].border }, squish, style]}>
      <Pressable
        {...press}
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        style={[styles.main, Boolean(detail) && styles.above]}>
        {children}
      </Pressable>
      {detail ? (
        <Pressable {...press} accessible={false} focusable={false} style={styles.detail}>
          {detail}
        </Pressable>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  tile: { borderRadius: radius.card, borderWidth: stroke.divider },
  main: { padding: space.xl, gap: space.xs },
  above: { paddingBottom: space.md },
  detail: { paddingHorizontal: space.xl, paddingBottom: space.xl, gap: space.sm },
});
