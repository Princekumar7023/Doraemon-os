import * as Haptics from 'expo-haptics';
import type { PropsWithChildren } from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { motion } from '@/theme/theme';

/** A light tap under the finger. Never worth an error. */
export function tick() {
  try {
    Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Virtual_Key)?.catch(() => {});
  } catch {
    // No haptics on this device.
  }
}

export type PressProps = Omit<PressableProps, 'style' | 'children'> &
  PropsWithChildren<{
    /** The look: applied to the part that squishes. */
    style?: StyleProp<ViewStyle>;
    /** The place in the layout: flex, margins, position. */
    containerStyle?: StyleProp<ViewStyle>;
    haptic?: boolean;
  }>;

/** A pressable that gives a little under the finger. */
export function Press({ children, style, containerStyle, haptic, onPressIn, onPressOut, ...props }: PressProps) {
  const pressed = useSharedValue(0);
  const squish = useAnimatedStyle(() => ({
    transform: [{ scale: 1 - pressed.get() * (1 - motion.pressScale) }],
  }));

  return (
    <Pressable
      accessibilityRole="button"
      {...props}
      style={containerStyle}
      onPressIn={(event) => {
        pressed.set(withSpring(1, motion.spring.fast));
        if (haptic) tick();
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        pressed.set(withSpring(0, motion.spring.fast));
        onPressOut?.(event);
      }}>
      <Animated.View style={[style, squish]}>{children}</Animated.View>
    </Pressable>
  );
}
