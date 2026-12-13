import type { PropsWithChildren } from 'react';
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { motion, radius, space, tile, type TileTone } from '@/theme/theme';

import { tick } from './Press';

type Props = PropsWithChildren<{
  tone: TileTone;
  onPress: () => void;
  accessibilityLabel?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}>;

/** A dark block in its category's colour. It squishes under the finger, its corners tighten, and it springs back. */
export function Tile({ children, tone, onPress, accessibilityLabel, testID, style }: Props) {
  const pressed = useSharedValue(0);
  const squish = useAnimatedStyle(() => ({
    borderRadius: radius.card - pressed.get() * (radius.card - radius.cardPressed),
    transform: [{ scale: 1 - pressed.get() * (1 - motion.pressScale) }],
  }));

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      onPressIn={() => {
        pressed.set(withSpring(1, motion.spring.standard));
        tick();
      }}
      onPressOut={() => pressed.set(withSpring(0, motion.spring.standard))}
      style={style}>
      <Animated.View style={[styles.tile, { backgroundColor: tile[tone] }, squish]}>{children}</Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: { borderRadius: radius.card, padding: space.xl, gap: space.xs },
});
