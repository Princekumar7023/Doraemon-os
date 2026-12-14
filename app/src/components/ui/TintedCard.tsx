import type { PropsWithChildren } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { motion, radius, space, stroke, tint, type Tone } from '@/theme/theme';

import { Press, tick } from './Press';

type Props = PropsWithChildren<{
  tone: Tone;
  /** A card with something to press. */
  onPress?: () => void;
  testID?: string;
  accessibilityLabel?: string;
  /** The look of the card. */
  style?: StyleProp<ViewStyle>;
  /** Its place in the layout. */
  containerStyle?: StyleProp<ViewStyle>;
}>;

/** A category's card: dark, with a little of its colour and a faint edge of it. Never a bright fill. */
export function TintedCard({ tone, onPress, testID, accessibilityLabel, style, containerStyle, children }: Props) {
  const look = [styles.card, { backgroundColor: tint[tone].fill, borderColor: tint[tone].border }, style];
  if (!onPress) {
    return (
      <View testID={testID} accessibilityLabel={accessibilityLabel} style={[look, containerStyle]}>
        {children}
      </View>
    );
  }
  return (
    <Press
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      // Waits a moment, so that a scroll that starts on a card does not press it.
      unstable_pressDelay={motion.pressDelayMs}
      onPress={() => {
        tick();
        onPress();
      }}
      containerStyle={containerStyle}
      style={look}>
      {children}
    </Press>
  );
}

const styles = StyleSheet.create({
  card: { padding: space.lg, gap: space.sm, borderRadius: radius.card, borderWidth: stroke.divider },
});
